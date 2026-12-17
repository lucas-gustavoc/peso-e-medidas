import { useMemo } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ChevronRight, Plus, Scale } from 'lucide-react';
import { EmptyState, PageHeader, SegmentedControl, Switch, Card, Button, Chip } from '../components/ui';
import { MetricChart } from '../components/MetricChart';
import { SummaryCards } from '../components/SummaryCards';
import {
  buildChartSeries,
  computeMetricSummary,
  countByMetric,
  entriesForMetric,
  filterEntriesByPeriod,
  getPeriodStart,
  sortByRecordedAt,
} from '../domain/analytics';
import { formatDateTime, formatMetricValue } from '../domain/formatters';
import type { MetricDefinition, PeriodFilter } from '../domain/models';
import { t } from '../i18n/ptBR';
import { useApp } from '../state/AppContext';

const PERIODS: PeriodFilter[] = ['7d', '30d', '90d', '1y', 'all'];

export function EvolutionPage() {
  const { metrics, measurements, settings, updateSettings, openQuickEntry } = useApp();
  const [searchParams, setSearchParams] = useSearchParams();

  const counts = useMemo(() => countByMetric(measurements), [measurements]);
  // Métricas selecionáveis: com registros ou ativas no formulário.
  const selectable = useMemo(
    () => metrics.filter((m) => m.isActive || (counts.get(m.id) ?? 0) > 0),
    [metrics, counts],
  );

  const metric: MetricDefinition | undefined = useMemo(() => {
    const requested = searchParams.get('metric');
    return (
      selectable.find((m) => m.id === requested) ??
      selectable.find((m) => m.slug === 'weight') ??
      selectable[0]
    );
  }, [searchParams, selectable]);

  const period = settings.defaultPeriod;
  const showTrend = settings.showTrendLine;

  const metricEntries = useMemo(() => (metric ? entriesForMetric(measurements, metric.id) : []), [measurements, metric]);
  const periodEntries = useMemo(() => filterEntriesByPeriod(metricEntries, period), [metricEntries, period]);
  const summary = useMemo(() => computeMetricSummary(periodEntries), [periodEntries]);
  const points = useMemo(() => {
    // Tendência calculada sobre todo o histórico e depois recortada no período.
    const start = getPeriodStart(period);
    return buildChartSeries(metricEntries).filter((p) => start === null || p.timestamp >= start);
  }, [metricEntries, period]);
  const recent = useMemo(() => sortByRecordedAt(metricEntries, 'desc').slice(0, 5), [metricEntries]);

  const selectMetric = (id: string) => setSearchParams({ metric: id }, { replace: true });

  if (measurements.length === 0) {
    return (
      <>
        <PageHeader title={t.nav.evolution} />
        <Card>
          <EmptyState
            icon={<Scale className="size-6" />}
            title="Comece registrando seu peso ou medidas"
            description="Os registros ficam salvos apenas neste dispositivo. Preencha só o que quiser — peso, algumas medidas ou tudo de uma vez."
            action={
              <Button variant="primary" onClick={openQuickEntry}>
                <Plus className="size-5" /> Fazer o primeiro registro
              </Button>
            }
          />
        </Card>
      </>
    );
  }

  return (
    <>
      <PageHeader title={t.nav.evolution} />

      {/* Seletor de métrica */}
      <div className="-mx-4 mb-4 overflow-x-auto px-4 md:mx-0 md:px-0" role="group" aria-label="Métrica">
        <div className="flex gap-2 pb-1 md:flex-wrap">
          {selectable.map((m) => (
            <Chip key={m.id} selected={m.id === metric?.id} onClick={() => selectMetric(m.id)}>
              {m.name}
            </Chip>
          ))}
        </div>
      </div>

      {/* Filtros */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <SegmentedControl
          ariaLabel="Período"
          className="w-full sm:w-auto"
          value={period}
          onChange={(p) => void updateSettings({ defaultPeriod: p })}
          options={PERIODS.map((p) => ({ value: p, label: t.periodsShort[p], ariaLabel: t.periods[p] }))}
        />
        <label className="flex items-center gap-2 text-sm text-slate-600 dark:text-slate-300">
          <Switch checked={showTrend} onChange={(v) => void updateSettings({ showTrendLine: v })} label={t.common.trend} />
          {t.common.trend}
        </label>
      </div>

      {metric && metricEntries.length === 0 ? (
        <Card>
          <EmptyState
            title={`Nenhum registro de ${metric.name.toLowerCase()}`}
            description="Use o botão + para adicionar o primeiro valor desta métrica."
            action={
              <Button variant="primary" onClick={openQuickEntry}>
                <Plus className="size-5" /> Registrar agora
              </Button>
            }
          />
        </Card>
      ) : metric && !summary ? (
        <Card>
          <EmptyState
            title={`Sem registros nos últimos ${t.periods[period]}`}
            description="Amplie o período para visualizar registros anteriores."
            action={
              <Button onClick={() => void updateSettings({ defaultPeriod: 'all' })}>Ver todo o histórico</Button>
            }
          />
        </Card>
      ) : (
        metric &&
        summary && (
          <div className="space-y-4">
            <Card className="px-2 pt-4 pb-2">
              <div className="mb-2 flex items-baseline justify-between px-2">
                <h2 className="font-semibold">{metric.name}</h2>
                <span className="num text-xs text-slate-500 dark:text-slate-400">
                  {summary.count} {summary.count === 1 ? 'registro' : 'registros'} · {t.periods[period]}
                </span>
              </div>
              <MetricChart points={points} unit={metric.canonicalUnit} showTrend={showTrend} />
            </Card>
            <SummaryCards summary={summary} unit={metric.canonicalUnit} />
          </div>
        )
      )}

      {metric && recent.length > 0 && (
        <section className="mt-6">
          <div className="mb-2 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-600 dark:text-slate-300">Registros recentes</h2>
            <Link
              to={`/historico?metric=${metric.id}`}
              className="inline-flex items-center gap-0.5 text-sm font-medium text-indigo-600 hover:text-indigo-500 dark:text-indigo-300"
            >
              Ver histórico <ChevronRight className="size-4" />
            </Link>
          </div>
          <Card className="divide-y divide-slate-100 p-0 dark:divide-slate-800">
            {recent.map((e) => (
              <div key={e.id} className="flex items-center justify-between gap-3 px-4 py-3">
                <div className="min-w-0">
                  <p className="num text-sm text-slate-600 dark:text-slate-300">{formatDateTime(e.recordedAt)}</p>
                  {e.note && <p className="truncate text-xs text-slate-500 dark:text-slate-400">{e.note}</p>}
                </div>
                <span className="num shrink-0 font-semibold">{formatMetricValue(e.value, metric.canonicalUnit)}</span>
              </div>
            ))}
          </Card>
        </section>
      )}
    </>
  );
}
