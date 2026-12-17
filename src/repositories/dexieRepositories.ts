import { SCHEMA_VERSION } from '../config';
import { DEFAULT_METRICS } from '../domain/defaultMetrics';
import { generateId, nextSyncStatus, nowIso } from '../domain/ids';
import type {
  AppSettings,
  BackupPayloadV1,
  ImportMode,
  ImportResult,
  MeasurementEntry,
  MetricDefinition,
} from '../domain/models';
import { getDefaultDatabase, type SettingsRow, type WeightTrackerDB } from './db';
import type {
  BackupRepository,
  MeasurementPatch,
  MeasurementRepository,
  MetricPatch,
  MetricRepository,
  NewMetricInput,
  NewSessionInput,
  Repositories,
  SettingsRepository,
} from './interfaces';

const SETTINGS_KEY = 'app' as const;

function stripKey(row: SettingsRow): AppSettings {
  const { key: _key, ...settings } = row;
  void _key;
  return settings;
}

function defaultSettings(userId: string): AppSettings {
  return {
    userId,
    theme: 'system',
    locale: 'pt-BR',
    unitSystem: 'metric',
    defaultPeriod: '30d',
    showTrendLine: true,
    schemaVersion: SCHEMA_VERSION,
    lastBackupAt: null,
  };
}

async function readSettings(db: WeightTrackerDB): Promise<AppSettings> {
  const row = await db.settings.get(SETTINGS_KEY);
  if (!row) throw new Error('Configurações não inicializadas. Chame initialize() antes.');
  return stripKey(row);
}

/** Insere métricas do catálogo padrão que ainda não existem (por `slug`). */
async function ensureDefaultMetrics(db: WeightTrackerDB, userId: string): Promise<void> {
  const existing = await db.metrics.toArray();
  const slugs = new Set(existing.map((m) => m.slug).filter((s): s is string => !!s));
  const now = nowIso();
  const toAdd: MetricDefinition[] = DEFAULT_METRICS.filter((d) => !slugs.has(d.slug)).map((d) => ({
    id: generateId(),
    userId,
    slug: d.slug,
    name: d.name,
    category: d.category,
    canonicalUnit: d.canonicalUnit,
    isSystem: true,
    isActive: d.isActive,
    sortOrder: d.sortOrder,
    createdAt: now,
    updatedAt: now,
    deletedAt: null,
    syncStatus: 'local',
  }));
  if (toAdd.length > 0) await db.metrics.bulkAdd(toAdd);
}

const isNewer = (incoming: { updatedAt: string }, local: { updatedAt: string }) =>
  Date.parse(incoming.updatedAt) > Date.parse(local.updatedAt);

export function createDexieRepositories(db: WeightTrackerDB = getDefaultDatabase()): Repositories {
  const touch = <T extends { syncStatus: MetricDefinition['syncStatus'] }>(current: T) => ({
    updatedAt: nowIso(),
    syncStatus: nextSyncStatus(current.syncStatus),
  });

  // ------------------------------------------------------------ Métricas
  const metrics: MetricRepository = {
    async list() {
      const all = await db.metrics.orderBy('sortOrder').toArray();
      return all.filter((m) => !m.deletedAt);
    },

    async create(input: NewMetricInput) {
      const name = input.name.trim();
      if (!name) throw new Error('Informe um nome para a métrica.');
      return db.transaction('rw', db.metrics, db.settings, async () => {
        const { userId } = await readSettings(db);
        const all = await db.metrics.toArray();
        const maxOrder = all.reduce((acc, m) => Math.max(acc, m.sortOrder), 0);
        const now = nowIso();
        const metric: MetricDefinition = {
          id: generateId(),
          userId,
          slug: null,
          name,
          category: input.category,
          canonicalUnit: input.canonicalUnit,
          isSystem: false,
          isActive: true,
          sortOrder: maxOrder + 10,
          createdAt: now,
          updatedAt: now,
          deletedAt: null,
          syncStatus: 'local',
        };
        await db.metrics.add(metric);
        return metric;
      });
    },

    async update(id: string, patch: MetricPatch) {
      await db.transaction('rw', db.metrics, async () => {
        const current = await db.metrics.get(id);
        if (!current) throw new Error('Métrica não encontrada.');
        const safePatch: MetricPatch = { ...patch };
        if (current.isSystem) {
          // Métricas do catálogo mantêm nome, categoria e unidade estáveis.
          delete safePatch.name;
          delete safePatch.category;
          delete safePatch.canonicalUnit;
        }
        if (safePatch.name !== undefined) {
          safePatch.name = safePatch.name.trim();
          if (!safePatch.name) throw new Error('Informe um nome para a métrica.');
        }
        await db.metrics.put({ ...current, ...safePatch, ...touch(current) });
      });
    },

    async swapOrder(idA: string, idB: string) {
      await db.transaction('rw', db.metrics, async () => {
        const [a, b] = await Promise.all([db.metrics.get(idA), db.metrics.get(idB)]);
        if (!a || !b) throw new Error('Métrica não encontrada.');
        await db.metrics.bulkPut([
          { ...a, sortOrder: b.sortOrder, ...touch(a) },
          { ...b, sortOrder: a.sortOrder, ...touch(b) },
        ]);
      });
    },

    async softDelete(id: string) {
      await db.transaction('rw', db.metrics, db.measurements, async () => {
        const current = await db.metrics.get(id);
        if (!current) throw new Error('Métrica não encontrada.');
        if (current.isSystem) throw new Error('Métricas do catálogo padrão não podem ser excluídas; apenas desativadas.');
        const now = nowIso();
        await db.metrics.put({ ...current, deletedAt: now, ...touch(current), updatedAt: now });
        const entries = await db.measurements.where('metricId').equals(id).toArray();
        const toDelete = entries
          .filter((e) => !e.deletedAt)
          .map((e) => ({ ...e, deletedAt: now, updatedAt: now, syncStatus: nextSyncStatus(e.syncStatus) }));
        if (toDelete.length) await db.measurements.bulkPut(toDelete);
      });
    },
  };

  // ------------------------------------------------------------ Medições
  const measurements: MeasurementRepository = {
    async list() {
      const all = await db.measurements.toArray();
      return all.filter((m) => !m.deletedAt);
    },

    async addSession(input: NewSessionInput) {
      if (input.values.length === 0) throw new Error('Nenhuma medida informada.');
      if (Number.isNaN(Date.parse(input.recordedAt))) throw new Error('Data inválida.');
      for (const v of input.values) {
        if (!Number.isFinite(v.value) || v.value <= 0) throw new Error('Valor inválido.');
      }
      return db.transaction('rw', db.measurements, db.settings, async () => {
        const { userId } = await readSettings(db);
        const now = nowIso();
        const sessionId = generateId();
        const recordedAt = new Date(input.recordedAt).toISOString();
        const note = input.note?.trim() ? input.note.trim() : null;
        const entries: MeasurementEntry[] = input.values.map((v) => ({
          id: generateId(),
          userId,
          metricId: v.metricId,
          sessionId,
          recordedAt,
          value: v.value,
          note,
          createdAt: now,
          updatedAt: now,
          deletedAt: null,
          syncStatus: 'local',
        }));
        await db.measurements.bulkAdd(entries);
        return entries;
      });
    },

    async update(id: string, patch: MeasurementPatch) {
      await db.transaction('rw', db.measurements, async () => {
        const current = await db.measurements.get(id);
        if (!current) throw new Error('Registro não encontrado.');
        const next: MeasurementEntry = { ...current };
        if (patch.value !== undefined) {
          if (!Number.isFinite(patch.value) || patch.value <= 0) throw new Error('Valor inválido.');
          next.value = patch.value;
        }
        if (patch.recordedAt !== undefined) {
          if (Number.isNaN(Date.parse(patch.recordedAt))) throw new Error('Data inválida.');
          next.recordedAt = new Date(patch.recordedAt).toISOString();
        }
        if (patch.note !== undefined) {
          next.note = patch.note?.trim() ? patch.note.trim() : null;
        }
        await db.measurements.put({ ...next, ...touch(current) });
      });
    },

    async softDelete(id: string) {
      await db.transaction('rw', db.measurements, async () => {
        const current = await db.measurements.get(id);
        if (!current) throw new Error('Registro não encontrado.');
        const t = touch(current);
        await db.measurements.put({ ...current, deletedAt: t.updatedAt, ...t });
      });
    },

    async restore(id: string) {
      await db.transaction('rw', db.measurements, async () => {
        const current = await db.measurements.get(id);
        if (!current) throw new Error('Registro não encontrado.');
        await db.measurements.put({ ...current, deletedAt: null, ...touch(current) });
      });
    },
  };

  // ------------------------------------------------------- Configurações
  const settings: SettingsRepository = {
    get: () => readSettings(db),
    async update(patch) {
      return db.transaction('rw', db.settings, async () => {
        const current = await readSettings(db);
        const next: AppSettings = { ...current, ...patch, userId: current.userId, schemaVersion: current.schemaVersion };
        await db.settings.put({ key: SETTINGS_KEY, ...next });
        return next;
      });
    },
  };

  // -------------------------------------------------------------- Backup
  const backup: BackupRepository = {
    async exportAll() {
      return db.transaction('r', db.metrics, db.measurements, db.settings, async () => ({
        settings: await readSettings(db),
        metrics: await db.metrics.orderBy('sortOrder').toArray(),
        measurements: await db.measurements.orderBy('recordedAt').toArray(),
      }));
    },

    async importBackup(payload: BackupPayloadV1, mode: ImportMode): Promise<ImportResult> {
      return db.transaction('rw', db.metrics, db.measurements, db.settings, async () => {
        const result: ImportResult = {
          mode,
          metricsAdded: 0,
          metricsUpdated: 0,
          measurementsAdded: 0,
          measurementsUpdated: 0,
          skipped: 0,
        };

        if (mode === 'replace') {
          const current = await readSettings(db);
          await db.metrics.clear();
          await db.measurements.clear();
          await db.metrics.bulkAdd(payload.metrics.map((m) => ({ ...m, syncStatus: 'local' as const })));
          await db.measurements.bulkAdd(payload.measurements.map((m) => ({ ...m, syncStatus: 'local' as const })));
          await db.settings.put({
            key: SETTINGS_KEY,
            ...current,
            ...payload.settings,
            userId: payload.userId,
            schemaVersion: SCHEMA_VERSION,
          });
          await ensureDefaultMetrics(db, payload.userId);
          result.metricsAdded = payload.metrics.length;
          result.measurementsAdded = payload.measurements.length;
          return result;
        }

        // ---- Mesclar: Last-Write-Wins por `updatedAt`, reconciliando métricas do catálogo por `slug`.
        const { userId } = await readSettings(db);
        const localMetrics = await db.metrics.toArray();
        const localById = new Map(localMetrics.map((m) => [m.id, m]));
        const localBySlug = new Map(localMetrics.filter((m) => m.slug).map((m) => [m.slug as string, m]));
        const metricIdMap = new Map<string, string>();

        for (const incoming of payload.metrics) {
          const byId = localById.get(incoming.id);
          const bySlug = !byId && incoming.isSystem && incoming.slug ? localBySlug.get(incoming.slug) : undefined;
          const local = byId ?? bySlug;

          if (!local) {
            const added: MetricDefinition = { ...incoming, userId, syncStatus: 'local' };
            await db.metrics.add(added);
            localById.set(added.id, added);
            metricIdMap.set(incoming.id, incoming.id);
            result.metricsAdded++;
            continue;
          }

          metricIdMap.set(incoming.id, local.id);
          if (isNewer(incoming, local)) {
            const merged: MetricDefinition = local.isSystem
              ? {
                  ...local,
                  isActive: incoming.isActive,
                  sortOrder: incoming.sortOrder,
                  updatedAt: incoming.updatedAt,
                  syncStatus: nextSyncStatus(local.syncStatus),
                }
              : {
                  ...incoming,
                  id: local.id,
                  userId: local.userId,
                  syncStatus: nextSyncStatus(local.syncStatus),
                };
            await db.metrics.put(merged);
            result.metricsUpdated++;
          } else {
            result.skipped++;
          }
        }

        for (const incoming of payload.measurements) {
          const metricId = metricIdMap.get(incoming.metricId) ?? incoming.metricId;
          const local = await db.measurements.get(incoming.id);
          if (!local) {
            await db.measurements.add({ ...incoming, metricId, userId, syncStatus: 'local' });
            result.measurementsAdded++;
          } else if (isNewer(incoming, local)) {
            await db.measurements.put({
              ...incoming,
              metricId,
              userId: local.userId,
              syncStatus: nextSyncStatus(local.syncStatus),
            });
            result.measurementsUpdated++;
          } else {
            result.skipped++;
          }
        }
        return result;
      });
    },
  };

  return {
    async initialize() {
      await db.transaction('rw', db.settings, db.metrics, async () => {
        let row = await db.settings.get(SETTINGS_KEY);
        if (!row) {
          row = { key: SETTINGS_KEY, ...defaultSettings(generateId()) };
          await db.settings.put(row);
        }
        await ensureDefaultMetrics(db, row.userId);
      });
    },
    metrics,
    measurements,
    settings,
    backup,
  };
}
