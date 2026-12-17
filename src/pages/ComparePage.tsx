import { useMemo, useState } from 'react';
import { ArrowRight, ArrowLeftRight } from 'lucide-react';
import { Card, Chip, EmptyState, PageHeader, SegmentedControl, cx, inputClass, labelClass } from '../components/ui';
import { DeltaIcon } from '../components/SummaryCards';
import { CATEGORY_ORDER } from '../domain/defaultMetrics';
import { computeComparison, sortByRecordedAt } from '../domain/analytics';
import {
  formatDateShort,
  formatDelta,
  formatMetricValue,
  formatSignedPercent,
  toLocalDateInputValue,
} from '../domain/formatters';
import type { ComparisonMode, ComparisonRow, MetricCategory } from '../domain/models';
import { t } from '../i18n/ptBR';
import { useApp } from '../state/AppContext';

type CategoryFilter = 'all' | MetricCategory;

export function ComparePage() {
  const { metrics, measurements } = useApp();
  const [mode, setMode] = useState<ComparisonMode>('first-vs-latest');
  const [category, setCategory] = useState<CategoryFilter>('all');

  const earliest = useMemo(() => sortByRecordedAt(measurements)[0], [measurements]);
  const today = toLocalDateInputValue(new Date());
  const [dateA, setDateA] = useState(() => (earliest ? toLocalDateInputValue(earliest.recordedAt) : today));
  const [dateB, setDateB] = useState(today);

  const rows = useMemo(
    () => computeComparison(metrics, measurements, mode, dateA, dateB),
    [metrics, measurements, mode, dateA, dateB],
  );
  const availableCategories = useMemo(
    () => CATEGORY_ORDER.filter((c) => rows.some((r) => r.metric.category === c)),
    [rows],
  );
  const visibleRows = category === 'all' ? rows : rows.filter((r) => r.metric.category === category);

  return (
    <>
      <PageHeader title={t.nav.compare} subtitle="Compare todas as medidas entre dois momentos." />

      <SegmentedControl
        ariaLabel="Modo de comparação"
        className="mb-4 w-full sm:w-auto"
        value={mode}
        onChange={setMode}
        options={[
          { value: 'first-vs-latest', label: 'Início vs. atual' },
          { value: 'custom-dates', label: 'Escolher datas' },
        ]}
      />

      {mode === 'custom-dates' && (
        <div className="mb-4 grid grid-cols-2 gap-3">
          <div>
            <label htmlFor="cmp-a" className={labelClass}>
              Data A
            </label>
            <input
              id="cmp-a"
              type="date"
              className={cx(inputClass, 'mt-1.5')}
              value={dateA}
              max={today}
              onChange={(e) => setDateA(e.target.value)}
            />
          </div>
          <div>
            <label htmlFor="cmp-b" className={labelClass}>
              Data B
            </label>
            <input
              id="cmp-b"
              type="date"
              className={cx(inputClass, 'mt-1.5')}
              value={dateB}
              max={today}
              onChange={(e) => setDateB(e.target.value)}
            />
          </div>
          <p className="col-span-2 text-xs text-slate-500 dark:text-slate-400">
            Para cada medida, é usado o último valor registrado até a data escolhida.
          </p>
        </div>
      )}

      {availableCategories.length > 1 && (
        <div className="-mx-4 mb-4 overflow-x-auto px-4 md:mx-0 md:px-0">
          <div className="flex gap-2 pb-1">
            <Chip selected={category === 'all'} onClick={() => setCategory('all')}>
              Todas
            </Chip>
            {availableCategories.map((c) => (
              <Chip key={c} selected={category === c} onClick={() => setCategory(c)}>
                {t.categories[c]}
              </Chip>
            ))}
          </div>
        </div>
      )}

      {visibleRows.length === 0 ? (
        <Card>
          <EmptyState
            icon={<ArrowLeftRight className="size-6" />}
            title="Nada para comparar ainda"
            description={
              measurements.length === 0
                ? 'Adicione registros para comparar sua evolução entre datas.'
                : 'Não há registros até as datas escolhidas.'
            }
          />
        </Card>
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {visibleRows.map((row) => (
            <ComparisonCard key={row.metric.id} row={row} />
          ))}
        </div>
      )}
    </>
  );
}

function ComparisonCard({ row }: { row: ComparisonRow }) {
  const unit = row.metric.canonicalUnit;
  return (
    <Card>
      <div className="mb-3 flex items-baseline justify-between gap-2">
        <h2 className="truncate font-semibold">{row.metric.name}</h2>
        {row.delta !== null && (
          <span className="num inline-flex shrink-0 items-center gap-1 rounded-lg bg-slate-100 px-2 py-0.5 text-sm font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-200">
            <DeltaIcon delta={row.delta} className="size-4 text-slate-400" />
            {formatDelta(row.delta, unit)}
          </span>
        )}
      </div>
      <div className="flex items-center gap-2">
        <ValueBlock label="A" point={row.a} unit={unit} />
        <ArrowRight className="size-4 shrink-0 text-slate-300 dark:text-slate-600" aria-hidden="true" />
        <ValueBlock label="B" point={row.b} unit={unit} />
      </div>
      {row.deltaPct !== null && row.delta !== 0 && (
        <p className="num mt-2 text-right text-xs text-slate-500 dark:text-slate-400">
          {formatSignedPercent(row.deltaPct)} em relação a A
        </p>
      )}
    </Card>
  );
}

function ValueBlock({
  label,
  point,
  unit,
}: {
  label: string;
  point: ComparisonRow['a'];
  unit: ComparisonRow['metric']['canonicalUnit'];
}) {
  return (
    <div className="min-w-0 flex-1 rounded-xl bg-slate-50 px-3 py-2 dark:bg-slate-800/60">
      <p className="text-[11px] font-medium tracking-wide text-slate-400 uppercase">{label}</p>
      {point ? (
        <>
          <p className="num truncate font-semibold">{formatMetricValue(point.value, unit)}</p>
          <p className="num text-xs text-slate-500 dark:text-slate-400">{formatDateShort(point.recordedAt)}</p>
        </>
      ) : (
        <>
          <p className="font-semibold text-slate-400">—</p>
          <p className="text-xs text-slate-400">sem registro</p>
        </>
      )}
    </div>
  );
}
