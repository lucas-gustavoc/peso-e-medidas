import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { History as HistoryIcon, Pencil, StickyNote, Trash2 } from 'lucide-react';
import { EditEntryModal } from '../components/EditEntryModal';
import { Button, Card, EmptyState, IconButton, PageHeader, SegmentedControl, cx, inputClass } from '../components/ui';
import { countByMetric, filterEntriesByPeriod, sortByRecordedAt } from '../domain/analytics';
import { formatDayHeading, formatMetricValue, formatTime, localDateKey } from '../domain/formatters';
import type { MeasurementEntry, MetricDefinition, PeriodFilter } from '../domain/models';
import { t } from '../i18n/ptBR';
import { useApp } from '../state/AppContext';

const PERIODS: PeriodFilter[] = ['7d', '30d', '90d', '1y', 'all'];
const DAYS_PAGE = 30;

interface SessionGroup {
  key: string;
  recordedAt: string;
  note: string | null;
  entries: MeasurementEntry[];
}

interface DayGroup {
  key: string;
  date: string;
  sessions: SessionGroup[];
}

function groupEntries(entries: MeasurementEntry[], metricOrder: Map<string, number>): DayGroup[] {
  const days: DayGroup[] = [];
  const dayIndex = new Map<string, DayGroup>();
  for (const e of entries) {
    const dKey = localDateKey(e.recordedAt);
    let day = dayIndex.get(dKey);
    if (!day) {
      day = { key: dKey, date: e.recordedAt, sessions: [] };
      dayIndex.set(dKey, day);
      days.push(day);
    }
    const sKey = `${e.sessionId ?? e.id}|${e.recordedAt}`;
    let session = day.sessions.find((s) => s.key === sKey);
    if (!session) {
      session = { key: sKey, recordedAt: e.recordedAt, note: e.note, entries: [] };
      day.sessions.push(session);
    }
    session.entries.push(e);
  }
  for (const day of days) {
    for (const s of day.sessions) {
      s.entries.sort((a, b) => (metricOrder.get(a.metricId) ?? 0) - (metricOrder.get(b.metricId) ?? 0));
      const notes = new Set(s.entries.map((e) => e.note ?? ''));
      s.note = notes.size === 1 ? s.entries[0].note : null;
    }
  }
  return days;
}

export function HistoryPage() {
  const { metrics, measurements, deleteMeasurement } = useApp();
  const [searchParams, setSearchParams] = useSearchParams();
  const [period, setPeriod] = useState<PeriodFilter>('all');
  const [visibleDays, setVisibleDays] = useState(DAYS_PAGE);
  const [editing, setEditing] = useState<MeasurementEntry | null>(null);

  const metricFilter = searchParams.get('metric') ?? 'all';
  const metricById = useMemo(() => new Map(metrics.map((m) => [m.id, m])), [metrics]);
  const metricOrder = useMemo(() => new Map(metrics.map((m) => [m.id, m.sortOrder])), [metrics]);
  const counts = useMemo(() => countByMetric(measurements), [measurements]);
  const metricsWithData = metrics.filter((m) => (counts.get(m.id) ?? 0) > 0);

  const days = useMemo(() => {
    const filtered = filterEntriesByPeriod(measurements, period).filter(
      (e) => metricById.has(e.metricId) && (metricFilter === 'all' || e.metricId === metricFilter),
    );
    return groupEntries(sortByRecordedAt(filtered, 'desc'), metricOrder);
  }, [measurements, period, metricFilter, metricById, metricOrder]);

  const setMetricFilter = (value: string) => {
    setVisibleDays(DAYS_PAGE);
    setSearchParams(value === 'all' ? {} : { metric: value }, { replace: true });
  };

  return (
    <>
      <PageHeader title={t.nav.history} />

      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center">
        <label htmlFor="hist-metric" className="sr-only">
          Filtrar por métrica
        </label>
        <select
          id="hist-metric"
          className={cx(inputClass, 'sm:max-w-60')}
          value={metricFilter}
          onChange={(e) => setMetricFilter(e.target.value)}
        >
          <option value="all">Todas as métricas</option>
          {metricsWithData.map((m) => (
            <option key={m.id} value={m.id}>
              {m.name}
            </option>
          ))}
        </select>
        <SegmentedControl
          ariaLabel="Período"
          className="w-full sm:w-auto"
          value={period}
          onChange={(p) => {
            setPeriod(p);
            setVisibleDays(DAYS_PAGE);
          }}
          options={PERIODS.map((p) => ({ value: p, label: t.periodsShort[p], ariaLabel: t.periods[p] }))}
        />
      </div>

      {days.length === 0 ? (
        <Card>
          <EmptyState
            icon={<HistoryIcon className="size-6" />}
            title="Nenhum registro encontrado"
            description={measurements.length === 0 ? 'Seus registros aparecerão aqui.' : 'Ajuste os filtros para ver outros registros.'}
          />
        </Card>
      ) : (
        <div className="space-y-5">
          {days.slice(0, visibleDays).map((day) => (
            <section key={day.key}>
              <h2 className="mb-2 text-sm font-semibold text-slate-500 capitalize dark:text-slate-400">
                {formatDayHeading(day.date)}
              </h2>
              <div className="space-y-2">
                {day.sessions.map((session) => (
                  <Card key={session.key} className="p-0">
                    <div className="flex items-center gap-2 border-b border-slate-100 px-4 py-2 dark:border-slate-800">
                      <span className="num text-xs font-medium text-slate-500 dark:text-slate-400">
                        {formatTime(session.recordedAt)}
                      </span>
                      {session.note && (
                        <span className="flex min-w-0 items-center gap-1 text-xs text-slate-500 dark:text-slate-400">
                          <StickyNote className="size-3.5 shrink-0" aria-hidden="true" />
                          <span className="truncate">{session.note}</span>
                        </span>
                      )}
                    </div>
                    <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                      {session.entries.map((entry) => (
                        <EntryRow
                          key={entry.id}
                          entry={entry}
                          metric={metricById.get(entry.metricId)}
                          showNote={!session.note && !!entry.note}
                          onEdit={() => setEditing(entry)}
                          onDelete={() => void deleteMeasurement(entry.id)}
                        />
                      ))}
                    </ul>
                  </Card>
                ))}
              </div>
            </section>
          ))}
          {days.length > visibleDays && (
            <div className="flex justify-center">
              <Button onClick={() => setVisibleDays((v) => v + DAYS_PAGE)}>Mostrar mais</Button>
            </div>
          )}
        </div>
      )}

      <EditEntryModal entry={editing} onClose={() => setEditing(null)} />
    </>
  );
}

function EntryRow({
  entry,
  metric,
  showNote,
  onEdit,
  onDelete,
}: {
  entry: MeasurementEntry;
  metric?: MetricDefinition;
  showNote: boolean;
  onEdit: () => void;
  onDelete: () => void;
}) {
  if (!metric) return null;
  return (
    <li className="flex items-center gap-2 py-1.5 pr-2 pl-4">
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm">{metric.name}</p>
        {showNote && <p className="truncate text-xs text-slate-500 dark:text-slate-400">{entry.note}</p>}
      </div>
      <span className="num shrink-0 font-semibold">{formatMetricValue(entry.value, metric.canonicalUnit)}</span>
      <div className="flex shrink-0">
        <IconButton onClick={onEdit} aria-label={`${t.common.edit} ${metric.name}`}>
          <Pencil className="size-4" />
        </IconButton>
        <IconButton onClick={onDelete} aria-label={`${t.common.delete} ${metric.name}`}>
          <Trash2 className="size-4" />
        </IconButton>
      </div>
    </li>
  );
}
