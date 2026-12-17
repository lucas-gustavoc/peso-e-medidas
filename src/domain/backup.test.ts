import { describe, expect, it } from 'vitest';
import {
  BackupValidationError,
  createBackupPayload,
  generateMeasurementsCsv,
  validateBackupPayload,
} from './backup';
import type { AppSettings, MeasurementEntry, MetricDefinition } from './models';

const settings: AppSettings = {
  userId: 'user-abc',
  theme: 'dark',
  locale: 'pt-BR',
  unitSystem: 'metric',
  defaultPeriod: '90d',
  showTrendLine: true,
  schemaVersion: 1,
  lastBackupAt: null,
};

const weightMetric: MetricDefinition = {
  id: 'm-1',
  userId: 'user-abc',
  slug: 'weight',
  name: 'Peso',
  category: 'weight',
  canonicalUnit: 'kg',
  isSystem: true,
  isActive: true,
  sortOrder: 0,
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
  deletedAt: null,
  syncStatus: 'local',
};

const entry: MeasurementEntry = {
  id: 'e-1',
  userId: 'user-abc',
  metricId: 'm-1',
  sessionId: 's-1',
  recordedAt: '2026-06-15T10:30:00.000Z',
  value: 79.4,
  note: 'Em jejum; após "treino"\nbom dia',
  createdAt: '2026-06-15T10:30:00.000Z',
  updatedAt: '2026-06-15T10:30:00.000Z',
  deletedAt: null,
  syncStatus: 'local',
};

describe('backup JSON', () => {
  it('gera e valida payload íntegro', () => {
    const payload = createBackupPayload(settings, [weightMetric], [entry], '2026-06-16T00:00:00.000Z');
    const validated = validateBackupPayload(JSON.stringify(payload));
    expect(validated.schemaVersion).toBe(1);
    expect(validated.userId).toBe('user-abc');
    expect(validated.metrics).toHaveLength(1);
    expect(validated.measurements).toHaveLength(1);
    expect(validated.settings.theme).toBe('dark');
  });

  it('rejeita JSON malformado, outro app, versão futura e referência quebrada', () => {
    expect(() => validateBackupPayload('{invalido')).toThrow(BackupValidationError);
    expect(() => validateBackupPayload(JSON.stringify({ app: 'outro', schemaVersion: 1 }))).toThrow(
      BackupValidationError,
    );

    const base = createBackupPayload(settings, [weightMetric], [entry]);
    expect(() => validateBackupPayload(JSON.stringify({ ...base, schemaVersion: 99 }))).toThrow(BackupValidationError);
    expect(() =>
      validateBackupPayload(
        JSON.stringify({
          ...base,
          measurements: [{ ...entry, metricId: 'nao-existe' }],
        }),
      ),
    ).toThrow(BackupValidationError);
  });
});

describe('generateMeasurementsCsv', () => {
  it('gera CSV com BOM UTF-8, vírgula decimal e escape de caracteres especiais', () => {
    const deleted: MeasurementEntry = { ...entry, id: 'e-del', deletedAt: '2026-06-16T00:00:00.000Z' };
    const csv = generateMeasurementsCsv([weightMetric], [entry, deleted]);
    expect(csv.startsWith('\uFEFF')).toBe(true);
    expect(csv).toContain('Data;Hora;Métrica;Categoria;Valor;Unidade;Observação;DataHoraISO');
    expect(csv).toContain(';Peso;Peso;79,4;kg;');
    // Escape RFC 4180 para ponto-e-vírgula, aspas e quebra de linha
    expect(csv).toContain('"Em jejum; após ""treino""\nbom dia"');
    // Registro excluído não deve aparecer
    expect(csv).not.toContain('e-del');
  });
});
