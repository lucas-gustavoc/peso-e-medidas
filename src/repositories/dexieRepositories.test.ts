import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createBackupPayload } from '../domain/backup';
import { DEFAULT_METRICS } from '../domain/defaultMetrics';
import { createDatabase, type WeightTrackerDB } from './db';
import { createDexieRepositories } from './dexieRepositories';
import type { Repositories } from './interfaces';

let db: WeightTrackerDB;
let repos: Repositories;
let seq = 0;

beforeEach(async () => {
  seq++;
  db = createDatabase(`test-wt-${Date.now()}-${seq}`);
  repos = createDexieRepositories(db);
  await repos.initialize();
});

afterEach(async () => {
  await db.delete();
});

describe('DexieRepositories', () => {
  it('inicializa perfil local (UUID) e catálogo padrão de forma idempotente', async () => {
    const settings1 = await repos.settings.get();
    const metrics1 = await repos.metrics.list();
    expect(settings1.userId).toMatch(/^[0-9a-f-]{36}$/i);
    expect(metrics1).toHaveLength(DEFAULT_METRICS.length);

    // Chamar novamente não duplica catálogo nem muda userId
    await repos.initialize();
    const settings2 = await repos.settings.get();
    const metrics2 = await repos.metrics.list();
    expect(settings2.userId).toBe(settings1.userId);
    expect(metrics2).toHaveLength(DEFAULT_METRICS.length);
  });

  it('cria, edita, faz soft delete e restaura medições mantendo metadados de sync', async () => {
    const weight = (await repos.metrics.list()).find((m) => m.slug === 'weight')!;
    const created = await repos.measurements.addSession({
      recordedAt: '2026-06-10T08:00:00.000Z',
      note: 'Em jejum',
      values: [{ metricId: weight.id, value: 82.5 }],
    });

    expect(created).toHaveLength(1);
    expect(created[0].syncStatus).toBe('local');
    expect(created[0].deletedAt).toBeNull();

    await repos.measurements.update(created[0].id, { value: 82.1, note: 'Ajustado' });
    let list = await repos.measurements.list();
    expect(list[0].value).toBe(82.1);
    expect(list[0].note).toBe('Ajustado');

    await repos.measurements.softDelete(created[0].id);
    expect(await repos.measurements.list()).toHaveLength(0);
    // Tombstone preservado no banco para sync futuro
    const raw = await db.measurements.get(created[0].id);
    expect(raw?.deletedAt).not.toBeNull();

    await repos.measurements.restore(created[0].id);
    list = await repos.measurements.list();
    expect(list).toHaveLength(1);
    expect(list[0].deletedAt).toBeNull();
  });

  it('cria, reordena e exclui métricas customizadas (mas bloqueia exclusão de métricas do sistema)', async () => {
    const weight = (await repos.metrics.list()).find((m) => m.slug === 'weight')!;
    await expect(repos.metrics.softDelete(weight.id)).rejects.toThrow();

    const custom = await repos.metrics.create({ name: 'Glúteo', category: 'circumference', canonicalUnit: 'cm' });
    expect(custom.isSystem).toBe(false);
    expect(custom.isActive).toBe(true);

    await repos.measurements.addSession({
      recordedAt: '2026-06-10T08:00:00.000Z',
      note: null,
      values: [{ metricId: custom.id, value: 98 }],
    });

    await repos.metrics.softDelete(custom.id);
    const list = await repos.metrics.list();
    expect(list.find((m) => m.id === custom.id)).toBeUndefined();
    expect(await repos.measurements.list()).toHaveLength(0);
  });

  it('mescla backup reconciliando slugs de sistema e aplicando Last-Write-Wins por updatedAt', async () => {
    // Dispositivo A cria um registro e exporta backup
    const dbA = createDatabase(`test-wt-a-${Date.now()}-${seq}`);
    const reposA = createDexieRepositories(dbA);
    await reposA.initialize();
    const weightA = (await reposA.metrics.list()).find((m) => m.slug === 'weight')!;
    const [entryA] = await reposA.measurements.addSession({
      recordedAt: '2026-06-05T08:00:00.000Z',
      note: 'Do celular',
      values: [{ metricId: weightA.id, value: 80.2 }],
    });
    const exportedA = await reposA.backup.exportAll();
    const payloadA = createBackupPayload(exportedA.settings, exportedA.metrics, exportedA.measurements);
    await dbA.delete();

    // Dispositivo B (repos) já tem outro peso e importa o backup de A em modo merge
    const weightB = (await repos.metrics.list()).find((m) => m.slug === 'weight')!;
    expect(weightA.id).not.toBe(weightB.id); // IDs diferentes, mesmo slug!

    await repos.measurements.addSession({
      recordedAt: '2026-06-06T08:00:00.000Z',
      note: 'Da web',
      values: [{ metricId: weightB.id, value: 79.9 }],
    });

    const mergeResult = await repos.backup.importBackup(payloadA, 'merge');
    expect(mergeResult.measurementsAdded).toBe(1);

    // O registro importado de A deve ter sido remapeado para o metricId de Peso em B (sem duplicar métrica Peso)
    const allMetricsB = await repos.metrics.list();
    expect(allMetricsB.filter((m) => m.slug === 'weight')).toHaveLength(1);
    const allMeasurementsB = await repos.measurements.list();
    expect(allMeasurementsB).toHaveLength(2);
    expect(allMeasurementsB.every((e) => e.metricId === weightB.id)).toBe(true);

    // Importar atualização mais recente do mesmo registro vence (LWW)
    const newerPayload = {
      ...payloadA,
      measurements: [
        {
          ...entryA,
          value: 80.0,
          updatedAt: '2099-01-01T00:00:00.000Z',
        },
      ],
    };
    const lwwResult = await repos.backup.importBackup(newerPayload, 'merge');
    expect(lwwResult.measurementsUpdated).toBe(1);
    const updated = await db.measurements.get(entryA.id);
    expect(updated?.value).toBe(80.0);
  });

  it('substitui toda a base local no modo replace', async () => {
    const weight = (await repos.metrics.list()).find((m) => m.slug === 'weight')!;
    await repos.measurements.addSession({
      recordedAt: '2026-06-01T08:00:00.000Z',
      note: 'Antes',
      values: [{ metricId: weight.id, value: 85 }],
    });

    const exported = await repos.backup.exportAll();
    const snapshot = createBackupPayload(exported.settings, exported.metrics, exported.measurements);

    // Adiciona outro registro depois do snapshot
    await repos.measurements.addSession({
      recordedAt: '2026-06-02T08:00:00.000Z',
      note: 'Depois',
      values: [{ metricId: weight.id, value: 84 }],
    });
    expect(await repos.measurements.list()).toHaveLength(2);

    await repos.backup.importBackup(snapshot, 'replace');
    const restored = await repos.measurements.list();
    expect(restored).toHaveLength(1);
    expect(restored[0].value).toBe(85);
  });
});
