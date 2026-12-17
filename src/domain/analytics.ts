import { TREND_EMA_ALPHA } from '../config';
import { endOfLocalDay, roundDelta } from './formatters';
import type {
  ChartPoint,
  ComparisonMode,
  ComparisonRow,
  MeasurementEntry,
  MetricDefinition,
  MetricSummary,
  PeriodFilter,
  ValuePoint,
} from './models';

const DAY_MS = 24 * 60 * 60 * 1000;

const PERIOD_DAYS: Record<Exclude<PeriodFilter, 'all'>, number> = {
  '7d': 7,
  '30d': 30,
  '90d': 90,
  '1y': 365,
};

const ts = (e: Pick<MeasurementEntry, 'recordedAt'>) => Date.parse(e.recordedAt);

/** Apenas registros não excluídos. */
export function activeOnly<T extends { deletedAt: string | null }>(items: readonly T[]): T[] {
  return items.filter((i) => !i.deletedAt);
}

/** Ordena cronologicamente (desempate por criação, para registros no mesmo instante). */
export function sortByRecordedAt(entries: readonly MeasurementEntry[], direction: 'asc' | 'desc' = 'asc'): MeasurementEntry[] {
  const sorted = [...entries].sort((a, b) => ts(a) - ts(b) || a.createdAt.localeCompare(b.createdAt));
  return direction === 'asc' ? sorted : sorted.reverse();
}

/** Início do período (ms) ou `null` para "Tudo". */
export function getPeriodStart(period: PeriodFilter, now: Date = new Date()): number | null {
  if (period === 'all') return null;
  return now.getTime() - PERIOD_DAYS[period] * DAY_MS;
}

/** Filtra registros ativos dentro do período selecionado. */
export function filterEntriesByPeriod(
  entries: readonly MeasurementEntry[],
  period: PeriodFilter,
  now: Date = new Date(),
): MeasurementEntry[] {
  const start = getPeriodStart(period, now);
  return activeOnly(entries).filter((e) => start === null || ts(e) >= start);
}

/** Registros ativos de uma métrica. */
export function entriesForMetric(entries: readonly MeasurementEntry[], metricId: string): MeasurementEntry[] {
  return activeOnly(entries).filter((e) => e.metricId === metricId);
}

/**
 * Série do gráfico em ordem cronológica, com eixo X em timestamp real
 * e linha de tendência por média móvel exponencial (EMA).
 * Calcule sobre o histórico completo e filtre por período depois,
 * para que a tendência não "reinicie" no início do período.
 */
export function buildChartSeries(entries: readonly MeasurementEntry[], alpha: number = TREND_EMA_ALPHA): ChartPoint[] {
  const sorted = sortByRecordedAt(activeOnly(entries));
  let ema: number | null = null;
  return sorted.map((e) => {
    ema = ema === null ? e.value : alpha * e.value + (1 - alpha) * ema;
    return {
      id: e.id,
      timestamp: ts(e),
      recordedAt: e.recordedAt,
      value: e.value,
      trend: Math.round(ema * 100) / 100,
      note: e.note,
    };
  });
}

const toPoint = (e: MeasurementEntry): ValuePoint => ({ value: e.value, recordedAt: e.recordedAt });

function variation(first: number, last: number): { delta: number; deltaPct: number | null } {
  const delta = roundDelta(last - first);
  const deltaPct = first !== 0 ? Math.round(((last - first) / first) * 1000) / 10 : null;
  return { delta, deltaPct };
}

/** Resumo numérico neutro de um conjunto de registros (normalmente já filtrado por período). */
export function computeMetricSummary(entries: readonly MeasurementEntry[]): MetricSummary | null {
  const sorted = sortByRecordedAt(activeOnly(entries));
  if (sorted.length === 0) return null;
  const values = sorted.map((e) => e.value);
  const first = sorted[0];
  const latest = sorted[sorted.length - 1];
  const sum = values.reduce((acc, v) => acc + v, 0);
  return {
    count: sorted.length,
    first: toPoint(first),
    latest: toPoint(latest),
    ...variation(first.value, latest.value),
    min: Math.min(...values),
    max: Math.max(...values),
    average: Math.round((sum / values.length) * 100) / 100,
  };
}

/** Registro mais recente com timestamp <= limite. */
function latestUntil(sortedAsc: readonly MeasurementEntry[], limit: number): MeasurementEntry | null {
  let found: MeasurementEntry | null = null;
  for (const e of sortedAsc) {
    if (ts(e) <= limit) found = e;
    else break;
  }
  return found;
}

/**
 * Comparativo de todas as métricas entre dois momentos.
 *  - `first-vs-latest`: primeiro registro vs. mais recente de cada métrica;
 *  - `custom-dates`: último valor conhecido até o fim de cada data (YYYY-MM-DD, horário local).
 * Métricas sem nenhum valor nos dois momentos são omitidas.
 */
export function computeComparison(
  metrics: readonly MetricDefinition[],
  entries: readonly MeasurementEntry[],
  mode: ComparisonMode,
  dateA?: string,
  dateB?: string,
): ComparisonRow[] {
  const active = activeOnly(entries);
  const byMetric = new Map<string, MeasurementEntry[]>();
  for (const e of active) {
    const list = byMetric.get(e.metricId);
    if (list) list.push(e);
    else byMetric.set(e.metricId, [e]);
  }

  const limitA = mode === 'custom-dates' && dateA ? endOfLocalDay(dateA) : null;
  const limitB = mode === 'custom-dates' && dateB ? endOfLocalDay(dateB) : null;

  const rows: ComparisonRow[] = [];
  const orderedMetrics = activeOnly(metrics).sort((x, y) => x.sortOrder - y.sortOrder);

  for (const metric of orderedMetrics) {
    const list = byMetric.get(metric.id);
    if (!list || list.length === 0) continue;
    const sorted = sortByRecordedAt(list);

    let a: MeasurementEntry | null;
    let b: MeasurementEntry | null;
    if (mode === 'first-vs-latest') {
      a = sorted[0];
      b = sorted[sorted.length - 1];
    } else {
      a = limitA !== null ? latestUntil(sorted, limitA) : null;
      b = limitB !== null ? latestUntil(sorted, limitB) : null;
    }
    if (!a && !b) continue;

    const v = a && b ? variation(a.value, b.value) : { delta: null, deltaPct: null };
    rows.push({
      metric,
      a: a ? toPoint(a) : null,
      b: b ? toPoint(b) : null,
      delta: v.delta,
      deltaPct: v.deltaPct,
    });
  }
  return rows;
}

/** Registro mais recente de cada métrica. */
export function latestByMetric(entries: readonly MeasurementEntry[]): Map<string, MeasurementEntry> {
  const map = new Map<string, MeasurementEntry>();
  for (const e of activeOnly(entries)) {
    const current = map.get(e.metricId);
    if (!current || ts(e) > ts(current) || (ts(e) === ts(current) && e.createdAt > current.createdAt)) {
      map.set(e.metricId, e);
    }
  }
  return map;
}

/** Quantidade de registros ativos por métrica. */
export function countByMetric(entries: readonly MeasurementEntry[]): Map<string, number> {
  const map = new Map<string, number>();
  for (const e of activeOnly(entries)) map.set(e.metricId, (map.get(e.metricId) ?? 0) + 1);
  return map;
}

/** Agrupa métricas por categoria, na ordem de exibição. */
export function groupMetricsByCategory<T extends { category: MetricDefinition['category']; sortOrder: number }>(
  metrics: readonly T[],
  order: readonly MetricDefinition['category'][],
): { category: MetricDefinition['category']; metrics: T[] }[] {
  return order
    .map((category) => ({
      category,
      metrics: metrics.filter((m) => m.category === category).sort((a, b) => a.sortOrder - b.sortOrder),
    }))
    .filter((g) => g.metrics.length > 0);
}

/** Domínio do eixo Y com folga, para evidenciar variações sem começar do zero. */
export function computeYDomain(values: readonly number[]): [number, number] {
  if (values.length === 0) return [0, 1];
  const min = Math.min(...values);
  const max = Math.max(...values);
  const range = max - min;
  const pad = range > 0 ? range * 0.15 : Math.max(Math.abs(max) * 0.02, 0.5);
  const lower = Math.max(0, Math.floor((min - pad) * 10) / 10);
  const upper = Math.ceil((max + pad) * 10) / 10;
  return [lower, upper];
}
