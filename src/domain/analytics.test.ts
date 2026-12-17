import { describe, expect, it } from 'vitest';
import {
  buildChartSeries,
  computeComparison,
  computeMetricSummary,
  computeYDomain,
  filterEntriesByPeriod,
} from './analytics';
import type { MeasurementEntry, MetricDefinition } from './models';

const USER_ID = 'user-1';

function makeMetric(overrides: Partial<MetricDefinition> = {}): MetricDefinition {
  return {
    id: 'm-weight',
    userId: USER_ID,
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
    ...overrides,
  };
}

function makeEntry(overrides: Partial<MeasurementEntry> = {}): MeasurementEntry {
  return {
    id: 'e-1',
    userId: USER_ID,
    metricId: 'm-weight',
    sessionId: null,
    recordedAt: '2026-06-01T08:00:00.000Z',
    value: 80,
    note: null,
    createdAt: '2026-06-01T08:00:00.000Z',
    updatedAt: '2026-06-01T08:00:00.000Z',
    deletedAt: null,
    syncStatus: 'local',
    ...overrides,
  };
}

describe('filterEntriesByPeriod', () => {
  const now = new Date('2026-06-30T12:00:00.000Z');
  const entries = [
    makeEntry({ id: 'old', recordedAt: '2025-01-01T08:00:00.000Z' }),
    makeEntry({ id: 'd40', recordedAt: '2026-05-21T08:00:00.000Z' }),
    makeEntry({ id: 'd10', recordedAt: '2026-06-20T08:00:00.000Z' }),
    makeEntry({ id: 'd2', recordedAt: '2026-06-28T08:00:00.000Z' }),
    makeEntry({ id: 'del', recordedAt: '2026-06-29T08:00:00.000Z', deletedAt: '2026-06-29T09:00:00.000Z' }),
  ];

  it('filtra por janela e ignora registros com soft delete', () => {
    expect(filterEntriesByPeriod(entries, '7d', now).map((e) => e.id)).toEqual(['d2']);
    expect(filterEntriesByPeriod(entries, '30d', now).map((e) => e.id)).toEqual(['d10', 'd2']);
    expect(filterEntriesByPeriod(entries, '90d', now).map((e) => e.id)).toEqual(['d40', 'd10', 'd2']);
    expect(filterEntriesByPeriod(entries, 'all', now).map((e) => e.id)).toEqual(['old', 'd40', 'd10', 'd2']);
  });
});

describe('buildChartSeries (EMA)', () => {
  it('ordena cronologicamente e calcula média móvel exponencial corretamente', () => {
    const entries = [
      makeEntry({ id: 'e3', recordedAt: '2026-06-03T08:00:00.000Z', value: 82 }),
      makeEntry({ id: 'e1', recordedAt: '2026-06-01T08:00:00.000Z', value: 80 }),
      makeEntry({ id: 'e2', recordedAt: '2026-06-02T08:00:00.000Z', value: 81 }),
    ];
    const series = buildChartSeries(entries, 0.3);
    expect(series.map((p) => p.id)).toEqual(['e1', 'e2', 'e3']);
    expect(series[0].trend).toBe(80);
    // 0.3 * 81 + 0.7 * 80 = 80.3
    expect(series[1].trend).toBe(80.3);
    // 0.3 * 82 + 0.7 * 80.3 = 80.81
    expect(series[2].trend).toBe(80.81);
  });

  it('preserva múltiplos registros no mesmo dia na ordem de horário', () => {
    const entries = [
      makeEntry({ id: 'pm', recordedAt: '2026-06-01T20:00:00.000Z', value: 81.2 }),
      makeEntry({ id: 'am', recordedAt: '2026-06-01T07:00:00.000Z', value: 80.0 }),
    ];
    const series = buildChartSeries(entries);
    expect(series.map((p) => p.id)).toEqual(['am', 'pm']);
  });
});

describe('computeMetricSummary', () => {
  it('retorna null quando não há registros ativos', () => {
    expect(computeMetricSummary([])).toBeNull();
    expect(computeMetricSummary([makeEntry({ deletedAt: '2026-06-02T00:00:00.000Z' })])).toBeNull();
  });

  it('calcula resumo com 1 registro', () => {
    const summary = computeMetricSummary([makeEntry({ value: 78.5 })]);
    expect(summary).toMatchObject({
      count: 1,
      delta: 0,
      deltaPct: 0,
      min: 78.5,
      max: 78.5,
      average: 78.5,
    });
  });

  it('calcula último, variação, mínimo, máximo e média com múltiplos registros', () => {
    const summary = computeMetricSummary([
      makeEntry({ id: '1', recordedAt: '2026-06-01T08:00:00.000Z', value: 80 }),
      makeEntry({ id: '2', recordedAt: '2026-06-10T08:00:00.000Z', value: 79 }),
      makeEntry({ id: '3', recordedAt: '2026-06-20T08:00:00.000Z', value: 78 }),
    ]);
    expect(summary).toMatchObject({
      count: 3,
      delta: -2,
      deltaPct: -2.5,
      min: 78,
      max: 80,
      average: 79,
    });
    expect(summary?.first.value).toBe(80);
    expect(summary?.latest.value).toBe(78);
  });
});

describe('computeComparison', () => {
  const weight = makeMetric({ id: 'w', slug: 'weight', name: 'Peso', sortOrder: 0 });
  const waist = makeMetric({ id: 'waist', slug: 'waist', name: 'Cintura', category: 'circumference', canonicalUnit: 'cm', sortOrder: 10 });
  const chest = makeMetric({ id: 'chest', slug: 'chest', name: 'Peito', category: 'circumference', canonicalUnit: 'cm', sortOrder: 20 });

  const entries = [
    makeEntry({ id: 'w1', metricId: 'w', recordedAt: '2026-05-01T12:00:00.000Z', value: 85 }),
    makeEntry({ id: 'w2', metricId: 'w', recordedAt: '2026-05-15T12:00:00.000Z', value: 83 }),
    makeEntry({ id: 'w3', metricId: 'w', recordedAt: '2026-06-01T12:00:00.000Z', value: 81 }),
    makeEntry({ id: 'c1', metricId: 'waist', recordedAt: '2026-05-10T12:00:00.000Z', value: 92 }),
    makeEntry({ id: 'c2', metricId: 'waist', recordedAt: '2026-06-01T12:00:00.000Z', value: 88 }),
  ];

  it('compara primeiro vs. mais recente e omite métricas sem registros', () => {
    const rows = computeComparison([weight, waist, chest], entries, 'first-vs-latest');
    expect(rows.map((r) => r.metric.id)).toEqual(['w', 'waist']);
    expect(rows[0].delta).toBe(-4);
    expect(rows[1].delta).toBe(-4);
  });

  it('compara duas datas escolhidas usando o último registro conhecido até cada data', () => {
    const rows = computeComparison([weight, waist, chest], entries, 'custom-dates', '2026-05-05', '2026-05-20');
    expect(rows.map((r) => r.metric.id)).toEqual(['w', 'waist']);
    // Peso: até 05/05 = 85; até 20/05 = 83
    expect(rows[0].a?.value).toBe(85);
    expect(rows[0].b?.value).toBe(83);
    expect(rows[0].delta).toBe(-2);
    // Cintura: nada até 05/05; até 20/05 = 92
    expect(rows[1].a).toBeNull();
    expect(rows[1].b?.value).toBe(92);
    expect(rows[1].delta).toBeNull();
  });
});

describe('computeYDomain', () => {
  it('adiciona margem confortável sem ficar negativo', () => {
    const [low, high] = computeYDomain([80, 82]);
    expect(low).toBeLessThan(80);
    expect(high).toBeGreaterThan(82);
    expect(low).toBeGreaterThanOrEqual(0);
  });
});
