import { useMemo, useState, type FormEvent } from 'react';
import { CATEGORY_ORDER } from '../domain/defaultMetrics';
import { groupMetricsByCategory, latestByMetric } from '../domain/analytics';
import {
  formatDayMonth,
  formatMetricValue,
  fromLocalDateTimeInputValue,
  parseLocaleNumber,
  toLocalDateTimeInputValue,
} from '../domain/formatters';
import type { MetricDefinition } from '../domain/models';
import { t } from '../i18n/ptBR';
import { useApp } from '../state/AppContext';
import { Modal } from './Modal';
import { Button, Switch, cx, inputClass, labelClass } from './ui';

const FORM_ID = 'quick-entry-form';
const FUTURE_TOLERANCE_MS = 5 * 60 * 1000;

/** Modal global de registro rápido (botão "+"). */
export function QuickEntryModal() {
  const { quickEntryOpen, closeQuickEntry } = useApp();
  return (
    <Modal
      open={quickEntryOpen}
      onClose={closeQuickEntry}
      title={t.nav.newEntry}
      footer={
        <>
          <Button variant="secondary" className="flex-1" onClick={closeQuickEntry}>
            {t.common.cancel}
          </Button>
          <Button variant="primary" className="flex-1" type="submit" form={FORM_ID}>
            {t.common.save}
          </Button>
        </>
      }
    >
      {/* Montado apenas quando aberto: o formulário sempre começa limpo. */}
      {quickEntryOpen && <QuickEntryForm onDone={closeQuickEntry} />}
    </Modal>
  );
}

function QuickEntryForm({ onDone }: { onDone: () => void }) {
  const { metrics, measurements, addSession, showToast } = useApp();
  const [recordedAt, setRecordedAt] = useState(() => toLocalDateTimeInputValue(new Date()));
  const [values, setValues] = useState<Record<string, string>>({});
  const [note, setNote] = useState('');
  const [showInactive, setShowInactive] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const latest = useMemo(() => latestByMetric(measurements), [measurements]);
  const hasInactive = metrics.some((m) => !m.isActive);
  const visible = useMemo(
    () => metrics.filter((m) => m.isActive || showInactive || values[m.id]),
    [metrics, showInactive, values],
  );
  const groups = useMemo(() => groupMetricsByCategory(visible, CATEGORY_ORDER), [visible]);
  const firstMetricId = groups[0]?.metrics[0]?.id;

  const setValue = (id: string, v: string) => {
    setValues((prev) => ({ ...prev, [id]: v }));
    if (errors[id]) {
      setErrors((prev) => {
        const next = { ...prev };
        delete next[id];
        return next;
      });
    }
    setFormError(null);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (submitting) return;

    const nextErrors: Record<string, string> = {};
    const parsed: { metricId: string; value: number }[] = [];
    for (const m of metrics) {
      const raw = values[m.id]?.trim();
      if (!raw) continue;
      const n = parseLocaleNumber(raw);
      if (n === null) nextErrors[m.id] = t.messages.invalidNumber;
      else parsed.push({ metricId: m.id, value: n });
    }

    const iso = fromLocalDateTimeInputValue(recordedAt);
    let dateError: string | null = null;
    if (!iso) dateError = t.messages.invalidDate;
    else if (Date.parse(iso) > Date.now() + FUTURE_TOLERANCE_MS) dateError = t.messages.futureDate;

    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) {
      setFormError('Corrija os valores destacados.');
      return;
    }
    if (dateError) {
      setFormError(dateError);
      return;
    }
    if (parsed.length === 0) {
      setFormError(t.messages.emptyEntry);
      return;
    }

    setSubmitting(true);
    try {
      await addSession({ recordedAt: iso as string, note: note.trim() || null, values: parsed });
      onDone();
    } catch (err) {
      console.error(err);
      showToast('Não foi possível salvar o registro.');
      setSubmitting(false);
    }
  };

  return (
    <form id={FORM_ID} onSubmit={handleSubmit} noValidate className="space-y-5">
      <div>
        <label htmlFor="qe-datetime" className={labelClass}>
          {t.common.dateTime}
        </label>
        <input
          id="qe-datetime"
          type="datetime-local"
          className={cx(inputClass, 'mt-1.5')}
          value={recordedAt}
          max={toLocalDateTimeInputValue(new Date())}
          onChange={(e) => {
            setRecordedAt(e.target.value);
            setFormError(null);
          }}
          required
        />
      </div>

      {groups.map((group) => (
        <fieldset key={group.category} className="space-y-2">
          <legend className="mb-1 text-xs font-semibold tracking-wide text-slate-500 uppercase dark:text-slate-400">
            {t.categories[group.category]}
          </legend>
          {group.metrics.map((m) => (
            <MetricInputRow
              key={m.id}
              metric={m}
              value={values[m.id] ?? ''}
              error={errors[m.id]}
              latestValue={latest.get(m.id)}
              autoFocus={m.id === firstMetricId}
              large={m.category === 'weight'}
              onChange={(v) => setValue(m.id, v)}
            />
          ))}
        </fieldset>
      ))}

      {hasInactive && (
        <div className="flex items-center justify-between gap-3 rounded-xl bg-slate-50 px-3 py-2.5 dark:bg-slate-800/60">
          <span className="text-sm text-slate-600 dark:text-slate-300">Mostrar métricas inativas</span>
          <Switch checked={showInactive} onChange={setShowInactive} label="Mostrar métricas inativas" />
        </div>
      )}

      <div>
        <label htmlFor="qe-note" className={labelClass}>
          {t.common.note} <span className="font-normal text-slate-400">(opcional)</span>
        </label>
        <textarea
          id="qe-note"
          rows={2}
          maxLength={280}
          className={cx(inputClass, 'mt-1.5 resize-none')}
          placeholder={t.common.notePlaceholder}
          value={note}
          onChange={(e) => setNote(e.target.value)}
        />
      </div>

      {formError && (
        <p role="alert" className="rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-800 dark:bg-amber-950/60 dark:text-amber-200">
          {formError}
        </p>
      )}
    </form>
  );
}

interface MetricInputRowProps {
  metric: MetricDefinition;
  value: string;
  error?: string;
  latestValue?: { value: number; recordedAt: string };
  autoFocus?: boolean;
  large?: boolean;
  onChange: (value: string) => void;
}

function MetricInputRow({ metric, value, error, latestValue, autoFocus, large, onChange }: MetricInputRowProps) {
  const inputId = `qe-metric-${metric.id}`;
  return (
    <div>
      <div className="flex items-center justify-between gap-3">
        <label htmlFor={inputId} className="min-w-0 flex-1">
          <span className={cx('block truncate font-medium', large ? 'text-base' : 'text-sm')}>{metric.name}</span>
          {latestValue && (
            <span className="num block text-xs text-slate-500 dark:text-slate-400">
              Último: {formatMetricValue(latestValue.value, metric.canonicalUnit)} · {formatDayMonth(latestValue.recordedAt)}
            </span>
          )}
        </label>
        <div className="relative w-32 shrink-0">
          <input
            id={inputId}
            type="text"
            inputMode="decimal"
            autoComplete="off"
            enterKeyHint="next"
            autoFocus={autoFocus}
            aria-invalid={!!error}
            aria-describedby={error ? `${inputId}-error` : undefined}
            placeholder="—"
            value={value}
            onChange={(e) => onChange(e.target.value)}
            className={cx(
              inputClass,
              'num pr-10 text-right',
              large && 'py-3 text-lg font-semibold',
              error && 'ring-2 ring-amber-500 focus:ring-amber-500',
            )}
          />
          <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-sm text-slate-400">
            {metric.canonicalUnit}
          </span>
        </div>
      </div>
      {error && (
        <p id={`${inputId}-error`} className="mt-1 text-right text-xs text-amber-700 dark:text-amber-300">
          {error}
        </p>
      )}
    </div>
  );
}
