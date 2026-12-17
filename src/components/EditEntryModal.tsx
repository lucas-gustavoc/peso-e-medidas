import { useState, type FormEvent } from 'react';
import {
  formatInputNumber,
  fromLocalDateTimeInputValue,
  parseLocaleNumber,
  toLocalDateTimeInputValue,
} from '../domain/formatters';
import type { MeasurementEntry } from '../domain/models';
import { t } from '../i18n/ptBR';
import { useApp } from '../state/AppContext';
import { Modal } from './Modal';
import { Button, cx, inputClass, labelClass } from './ui';

const FORM_ID = 'edit-entry-form';

interface EditEntryModalProps {
  entry: MeasurementEntry | null;
  onClose: () => void;
}

/** Edição de um registro existente (valor, data/hora e observação). */
export function EditEntryModal({ entry, onClose }: EditEntryModalProps) {
  return (
    <Modal
      open={!!entry}
      onClose={onClose}
      title="Editar registro"
      footer={
        <>
          <Button variant="secondary" className="flex-1" onClick={onClose}>
            {t.common.cancel}
          </Button>
          <Button variant="primary" className="flex-1" type="submit" form={FORM_ID}>
            {t.common.save}
          </Button>
        </>
      }
    >
      {entry && <EditEntryForm key={entry.id} entry={entry} onDone={onClose} />}
    </Modal>
  );
}

function EditEntryForm({ entry, onDone }: { entry: MeasurementEntry; onDone: () => void }) {
  const { metrics, updateMeasurement, showToast } = useApp();
  const metric = metrics.find((m) => m.id === entry.metricId);
  const [value, setValue] = useState(() => formatInputNumber(entry.value));
  const [recordedAt, setRecordedAt] = useState(() => toLocalDateTimeInputValue(entry.recordedAt));
  const [note, setNote] = useState(entry.note ?? '');
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const n = parseLocaleNumber(value);
    if (n === null) return setError(t.messages.invalidNumber);
    const iso = fromLocalDateTimeInputValue(recordedAt);
    if (!iso) return setError(t.messages.invalidDate);
    if (Date.parse(iso) > Date.now() + 5 * 60 * 1000) return setError(t.messages.futureDate);
    try {
      await updateMeasurement(entry.id, { value: n, recordedAt: iso, note: note.trim() || null });
      onDone();
    } catch (err) {
      console.error(err);
      showToast('Não foi possível atualizar o registro.');
    }
  };

  return (
    <form id={FORM_ID} onSubmit={handleSubmit} noValidate className="space-y-4">
      <div>
        <label htmlFor="ee-value" className={labelClass}>
          {metric?.name ?? 'Valor'}
        </label>
        <div className="relative mt-1.5">
          <input
            id="ee-value"
            type="text"
            inputMode="decimal"
            autoComplete="off"
            autoFocus
            className={cx(inputClass, 'num pr-12 text-lg font-semibold')}
            value={value}
            onChange={(e) => {
              setValue(e.target.value);
              setError(null);
            }}
          />
          <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-sm text-slate-400">
            {metric?.canonicalUnit}
          </span>
        </div>
      </div>
      <div>
        <label htmlFor="ee-datetime" className={labelClass}>
          {t.common.dateTime}
        </label>
        <input
          id="ee-datetime"
          type="datetime-local"
          className={cx(inputClass, 'mt-1.5')}
          value={recordedAt}
          max={toLocalDateTimeInputValue(new Date())}
          onChange={(e) => {
            setRecordedAt(e.target.value);
            setError(null);
          }}
        />
      </div>
      <div>
        <label htmlFor="ee-note" className={labelClass}>
          {t.common.note} <span className="font-normal text-slate-400">(opcional)</span>
        </label>
        <textarea
          id="ee-note"
          rows={2}
          maxLength={280}
          className={cx(inputClass, 'mt-1.5 resize-none')}
          placeholder={t.common.notePlaceholder}
          value={note}
          onChange={(e) => setNote(e.target.value)}
        />
      </div>
      {error && (
        <p role="alert" className="rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-800 dark:bg-amber-950/60 dark:text-amber-200">
          {error}
        </p>
      )}
    </form>
  );
}
