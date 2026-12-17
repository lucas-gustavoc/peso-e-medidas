import { BACKUP_APP_ID, SCHEMA_VERSION } from '../config';
import { activeOnly, sortByRecordedAt } from './analytics';
import { t } from '../i18n/ptBR';
import { formatDateShort, formatTime } from './formatters';
import type {
  AppSettings,
  BackupPayloadV1,
  CanonicalUnit,
  MeasurementEntry,
  MetricCategory,
  MetricDefinition,
  SyncStatus,
} from './models';

export class BackupValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'BackupValidationError';
  }
}

/**
 * Monta o payload de backup completo. Inclui registros excluídos logicamente
 * (tombstones) para que exclusões também sejam propagadas ao mesclar.
 */
export function createBackupPayload(
  settings: AppSettings,
  metrics: readonly MetricDefinition[],
  measurements: readonly MeasurementEntry[],
  exportedAt: string = new Date().toISOString(),
): BackupPayloadV1 {
  return {
    app: BACKUP_APP_ID,
    schemaVersion: SCHEMA_VERSION,
    exportedAt,
    userId: settings.userId,
    settings: {
      theme: settings.theme,
      defaultPeriod: settings.defaultPeriod,
      showTrendLine: settings.showTrendLine,
      locale: settings.locale,
      unitSystem: settings.unitSystem,
    },
    metrics: [...metrics],
    measurements: [...measurements],
  };
}

// ------------------------------------------------------------- Validação

const CATEGORIES: readonly MetricCategory[] = ['weight', 'circumference', 'body_composition', 'custom'];
const UNITS: readonly CanonicalUnit[] = ['kg', 'cm', '%'];
const SYNC_STATUSES: readonly SyncStatus[] = ['local', 'pending', 'synced'];
const THEMES = ['system', 'light', 'dark'] as const;
const PERIODS = ['7d', '30d', '90d', '1y', 'all'] as const;

type Raw = Record<string, unknown>;

const isObject = (v: unknown): v is Raw => typeof v === 'object' && v !== null && !Array.isArray(v);
const isNonEmptyString = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0;
const isIsoDate = (v: unknown): v is string => typeof v === 'string' && !Number.isNaN(Date.parse(v));

function fail(message: string): never {
  throw new BackupValidationError(message);
}

function optionalIso(v: unknown, field: string, where: string): string | null {
  if (v === null || v === undefined) return null;
  if (!isIsoDate(v)) fail(`${where}: campo "${field}" possui data inválida.`);
  return new Date(v).toISOString();
}

function requiredIso(v: unknown, field: string, where: string): string {
  if (!isIsoDate(v)) fail(`${where}: campo "${field}" ausente ou inválido.`);
  return new Date(v).toISOString();
}

function parseMetric(raw: unknown, index: number, userId: string): MetricDefinition {
  const where = `Métrica #${index + 1}`;
  if (!isObject(raw)) fail(`${where}: formato inválido.`);
  if (!isNonEmptyString(raw.id)) fail(`${where}: "id" ausente.`);
  if (!isNonEmptyString(raw.name)) fail(`${where}: "name" ausente.`);
  if (!CATEGORIES.includes(raw.category as MetricCategory)) fail(`${where}: categoria inválida.`);
  if (!UNITS.includes(raw.canonicalUnit as CanonicalUnit)) fail(`${where}: unidade inválida.`);
  const createdAt = requiredIso(raw.createdAt, 'createdAt', where);
  return {
    id: raw.id,
    userId: isNonEmptyString(raw.userId) ? raw.userId : userId,
    slug: isNonEmptyString(raw.slug) ? raw.slug : null,
    name: raw.name.trim(),
    category: raw.category as MetricCategory,
    canonicalUnit: raw.canonicalUnit as CanonicalUnit,
    isSystem: raw.isSystem === true,
    isActive: raw.isActive !== false,
    sortOrder: typeof raw.sortOrder === 'number' && Number.isFinite(raw.sortOrder) ? raw.sortOrder : 1000 + index,
    createdAt,
    updatedAt: raw.updatedAt === undefined ? createdAt : requiredIso(raw.updatedAt, 'updatedAt', where),
    deletedAt: optionalIso(raw.deletedAt, 'deletedAt', where),
    syncStatus: SYNC_STATUSES.includes(raw.syncStatus as SyncStatus) ? (raw.syncStatus as SyncStatus) : 'local',
  };
}

function parseMeasurement(raw: unknown, index: number, userId: string, metricIds: Set<string>): MeasurementEntry {
  const where = `Registro #${index + 1}`;
  if (!isObject(raw)) fail(`${where}: formato inválido.`);
  if (!isNonEmptyString(raw.id)) fail(`${where}: "id" ausente.`);
  if (!isNonEmptyString(raw.metricId)) fail(`${where}: "metricId" ausente.`);
  if (!metricIds.has(raw.metricId)) fail(`${where}: referencia uma métrica inexistente no backup.`);
  if (typeof raw.value !== 'number' || !Number.isFinite(raw.value) || raw.value <= 0) {
    fail(`${where}: valor numérico inválido.`);
  }
  const createdAt = requiredIso(raw.createdAt, 'createdAt', where);
  return {
    id: raw.id,
    userId: isNonEmptyString(raw.userId) ? raw.userId : userId,
    metricId: raw.metricId,
    sessionId: isNonEmptyString(raw.sessionId) ? raw.sessionId : null,
    recordedAt: requiredIso(raw.recordedAt, 'recordedAt', where),
    value: raw.value,
    note: isNonEmptyString(raw.note) ? raw.note : null,
    createdAt,
    updatedAt: raw.updatedAt === undefined ? createdAt : requiredIso(raw.updatedAt, 'updatedAt', where),
    deletedAt: optionalIso(raw.deletedAt, 'deletedAt', where),
    syncStatus: SYNC_STATUSES.includes(raw.syncStatus as SyncStatus) ? (raw.syncStatus as SyncStatus) : 'local',
  };
}

/** Valida e normaliza o conteúdo de um arquivo de backup JSON. */
export function validateBackupPayload(rawJson: string): BackupPayloadV1 {
  let data: unknown;
  try {
    data = JSON.parse(rawJson);
  } catch {
    fail('O arquivo não é um JSON válido.');
  }
  if (!isObject(data)) fail('Estrutura de backup inválida.');
  if (data.app !== BACKUP_APP_ID) fail('Este arquivo não é um backup deste aplicativo.');
  if (typeof data.schemaVersion !== 'number' || !Number.isInteger(data.schemaVersion) || data.schemaVersion < 1) {
    fail('Versão do backup ausente ou inválida.');
  }
  if (data.schemaVersion > SCHEMA_VERSION) {
    fail('Este backup foi gerado por uma versão mais nova do aplicativo. Atualize o app para importá-lo.');
  }
  if (!isNonEmptyString(data.userId)) fail('Backup sem identificador de usuário.');
  if (!Array.isArray(data.metrics)) fail('Backup sem lista de métricas.');
  if (!Array.isArray(data.measurements)) fail('Backup sem lista de registros.');

  const userId = data.userId;
  const metrics = data.metrics.map((m, i) => parseMetric(m, i, userId));
  const metricIds = new Set(metrics.map((m) => m.id));
  if (metricIds.size !== metrics.length) fail('Backup contém métricas duplicadas.');
  const measurements = data.measurements.map((m, i) => parseMeasurement(m, i, userId, metricIds));

  const s = isObject(data.settings) ? data.settings : {};
  return {
    app: BACKUP_APP_ID,
    schemaVersion: data.schemaVersion,
    exportedAt: isIsoDate(data.exportedAt) ? new Date(data.exportedAt).toISOString() : new Date().toISOString(),
    userId,
    settings: {
      theme: THEMES.includes(s.theme as (typeof THEMES)[number]) ? (s.theme as (typeof THEMES)[number]) : 'system',
      defaultPeriod: PERIODS.includes(s.defaultPeriod as (typeof PERIODS)[number])
        ? (s.defaultPeriod as (typeof PERIODS)[number])
        : '30d',
      showTrendLine: s.showTrendLine === true,
      locale: 'pt-BR',
      unitSystem: 'metric',
    },
    metrics,
    measurements,
  };
}

// ------------------------------------------------------------------ CSV

const CSV_SEPARATOR = ';';

function csvField(value: string): string {
  if (/[;"\r\n]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

/**
 * Gera CSV (UTF-8 com BOM, separador ";" e vírgula decimal) compatível
 * com Excel em PT-BR e Google Sheets. Inclui apenas registros ativos.
 */
export function generateMeasurementsCsv(
  metrics: readonly MetricDefinition[],
  measurements: readonly MeasurementEntry[],
): string {
  const metricById = new Map(activeOnly(metrics).map((m) => [m.id, m]));
  const header = ['Data', 'Hora', 'Métrica', 'Categoria', 'Valor', 'Unidade', 'Observação', 'DataHoraISO'];
  const lines = [header.join(CSV_SEPARATOR)];

  for (const e of sortByRecordedAt(activeOnly(measurements))) {
    const metric = metricById.get(e.metricId);
    if (!metric) continue;
    const row = [
      formatDateShort(e.recordedAt),
      formatTime(e.recordedAt),
      metric.name,
      t.categories[metric.category],
      String(e.value).replace('.', ','),
      metric.canonicalUnit,
      e.note ?? '',
      e.recordedAt,
    ];
    lines.push(row.map(csvField).join(CSV_SEPARATOR));
  }
  return '\uFEFF' + lines.join('\r\n') + '\r\n';
}
