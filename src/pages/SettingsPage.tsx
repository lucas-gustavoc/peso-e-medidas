import { useMemo, useState, type FormEvent } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Database,
  Download,
  FileSpreadsheet,
  Pencil,
  Plus,
  Trash2,
  Upload,
} from 'lucide-react';
import { ConfirmDialog, Modal } from '../components/Modal';
import {
  Button,
  Card,
  IconButton,
  PageHeader,
  SegmentedControl,
  Switch,
  cx,
  inputClass,
  labelClass,
} from '../components/ui';
import { BACKUP_REMINDER_DAYS } from '../config';
import { activeOnly, countByMetric, groupMetricsByCategory } from '../domain/analytics';
import { BackupValidationError, validateBackupPayload } from '../domain/backup';
import { CATEGORY_ORDER, CUSTOM_METRIC_CATEGORIES, UNITS } from '../domain/defaultMetrics';
import { formatDateShort, formatDateTime } from '../domain/formatters';
import type {
  BackupPayloadV1,
  CanonicalUnit,
  ImportMode,
  MetricCategory,
  MetricDefinition,
  ThemePreference,
} from '../domain/models';
import { t } from '../i18n/ptBR';
import { getFileAdapter } from '../platform/fileAdapter';
import { useApp } from '../state/AppContext';

const THEMES: ThemePreference[] = ['system', 'light', 'dark'];
const DAY_MS = 24 * 60 * 60 * 1000;

export function SettingsPage() {
  const {
    metrics,
    measurements,
    settings,
    updateSettings,
    createMetric,
    updateMetric,
    moveMetric,
    deleteMetric,
    exportBackupJson,
    exportCsv,
    importBackup,
    showToast,
  } = useApp();

  const [metricModal, setMetricModal] = useState<{ mode: 'create' } | { mode: 'edit'; metric: MetricDefinition } | null>(
    null,
  );
  const [deletingMetric, setDeletingMetric] = useState<MetricDefinition | null>(null);
  const [pendingImport, setPendingImport] = useState<{ fileName: string; payload: BackupPayloadV1 } | null>(null);
  const [importError, setImportError] = useState<string | null>(null);
  const [busyImport, setBusyImport] = useState(false);

  const counts = useMemo(() => countByMetric(measurements), [measurements]);
  const groups = useMemo(() => groupMetricsByCategory(metrics, CATEGORY_ORDER), [metrics]);

  const needsBackupReminder = useMemo(() => {
    if (measurements.length === 0) return false;
    if (!settings.lastBackupAt) return true;
    return Date.now() - Date.parse(settings.lastBackupAt) >= BACKUP_REMINDER_DAYS * DAY_MS;
  }, [measurements.length, settings.lastBackupAt]);

  const handlePickImportFile = async () => {
    setImportError(null);
    try {
      const picked = await getFileAdapter().pickTextFile('.json,application/json');
      if (!picked) return;
      const payload = validateBackupPayload(picked.content);
      setPendingImport({ fileName: picked.name, payload });
    } catch (err) {
      if (err instanceof BackupValidationError) {
        setImportError(err.message);
      } else {
        console.error(err);
        setImportError('Não foi possível ler o arquivo selecionado.');
      }
    }
  };

  const handleConfirmImport = async (mode: ImportMode) => {
    if (!pendingImport || busyImport) return;
    setBusyImport(true);
    try {
      const res = await importBackup(pendingImport.payload, mode);
      setPendingImport(null);
      if (mode === 'replace') {
        showToast(`Backup restaurado (${res.measurementsAdded} registros)`);
      } else {
        const total = res.measurementsAdded + res.measurementsUpdated;
        showToast(
          total > 0
            ? `Mesclagem concluída (${res.measurementsAdded} novos, ${res.measurementsUpdated} atualizados)`
            : 'Nenhum registro mais recente encontrado no backup',
        );
      }
    } catch (err) {
      console.error(err);
      showToast('Falha ao importar o backup.');
    } finally {
      setBusyImport(false);
    }
  };

  return (
    <>
      <PageHeader title={t.nav.settings} />

      <div className="space-y-6">
        {/* Aparência */}
        <section>
          <h2 className="mb-2 text-sm font-semibold text-slate-600 dark:text-slate-300">Aparência</h2>
          <Card className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="font-medium">Tema</p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Acompanhe o tema do sistema ou fixe claro/escuro.
              </p>
            </div>
            <SegmentedControl
              ariaLabel="Tema visual"
              className="w-full sm:w-auto"
              value={settings.theme}
              onChange={(theme) => void updateSettings({ theme })}
              options={THEMES.map((th) => ({ value: th, label: t.themes[th] }))}
            />
          </Card>
        </section>

        {/* Dados e Backup Local */}
        <section>
          <h2 className="mb-2 text-sm font-semibold text-slate-600 dark:text-slate-300">Dados e backup local</h2>
          <Card className="space-y-4">
            <div className="flex items-start gap-3">
              <div className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                <Database className="size-4" aria-hidden="true" />
              </div>
              <div className="min-w-0 text-sm">
                <p className="font-medium">Armazenamento local neste dispositivo</p>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  Seus dados não saem do aparelho. Faça backups periódicos em JSON para evitar perdas ou transferir para
                  outro dispositivo.
                </p>
                <p className="num mt-1 text-xs text-slate-500 dark:text-slate-400">
                  {settings.lastBackupAt
                    ? `Último backup: ${formatDateShort(settings.lastBackupAt)}`
                    : 'Nenhum backup realizado ainda'}
                  {needsBackupReminder && ' · Recomendado fazer backup'}
                </p>
              </div>
            </div>

            <div className="grid gap-2 sm:grid-cols-3">
              <Button variant="primary" onClick={() => void exportBackupJson()}>
                <Download className="size-4" /> Exportar JSON
              </Button>
              <Button variant="secondary" onClick={() => void handlePickImportFile()}>
                <Upload className="size-4" /> Importar JSON
              </Button>
              <Button variant="secondary" onClick={() => void exportCsv()} disabled={measurements.length === 0}>
                <FileSpreadsheet className="size-4" /> Exportar CSV
              </Button>
            </div>

            {importError && (
              <p
                role="alert"
                className="rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-800 dark:bg-amber-950/60 dark:text-amber-200"
              >
                {importError}
              </p>
            )}
          </Card>
        </section>

        {/* Métricas Corporais */}
        <section>
          <div className="mb-2 flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-slate-600 dark:text-slate-300">Métricas corporais</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Ative o que deseja no registro rápido; desativar não apaga o histórico.
              </p>
            </div>
            <Button size="sm" variant="primary" onClick={() => setMetricModal({ mode: 'create' })}>
              <Plus className="size-4" /> Nova métrica
            </Button>
          </div>

          <div className="space-y-4">
            {groups.map((group) => (
              <Card key={group.category} className="p-0">
                <div className="border-b border-slate-100 px-4 py-2.5 dark:border-slate-800">
                  <h3 className="text-xs font-semibold tracking-wide text-slate-500 uppercase dark:text-slate-400">
                    {t.categories[group.category]}
                  </h3>
                </div>
                <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                  {group.metrics.map((m, idx) => {
                    const count = counts.get(m.id) ?? 0;
                    const isFirst = idx === 0;
                    const isLast = idx === group.metrics.length - 1;
                    return (
                      <li key={m.id} className="flex items-center gap-2 py-2.5 pr-3 pl-4">
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-medium">{m.name}</p>
                          <p className="num text-xs text-slate-500 dark:text-slate-400">
                            {m.canonicalUnit}
                            {count > 0 && ` · ${count} ${count === 1 ? 'registro' : 'registros'}`}
                          </p>
                        </div>

                        <div className="flex shrink-0 items-center gap-0.5">
                          {group.metrics.length > 1 && (
                            <>
                              <IconButton
                                disabled={isFirst}
                                onClick={() => void moveMetric(m.id, 'up')}
                                aria-label={`Subir ${m.name}`}
                              >
                                <ArrowUp className="size-4" />
                              </IconButton>
                              <IconButton
                                disabled={isLast}
                                onClick={() => void moveMetric(m.id, 'down')}
                                aria-label={`Descer ${m.name}`}
                              >
                                <ArrowDown className="size-4" />
                              </IconButton>
                            </>
                          )}

                          {!m.isSystem && (
                            <>
                              <IconButton
                                onClick={() => setMetricModal({ mode: 'edit', metric: m })}
                                aria-label={`Editar ${m.name}`}
                              >
                                <Pencil className="size-4" />
                              </IconButton>
                              <IconButton onClick={() => setDeletingMetric(m)} aria-label={`Excluir ${m.name}`}>
                                <Trash2 className="size-4" />
                              </IconButton>
                            </>
                          )}

                          <Switch
                            className="ml-1.5"
                            checked={m.isActive}
                            onChange={(isActive) => void updateMetric(m.id, { isActive })}
                            label={`Ativar ${m.name} no registro rápido`}
                          />
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </Card>
            ))}
          </div>
        </section>
      </div>

      {/* Modal criar/editar métrica customizada */}
      <MetricFormModal
        state={metricModal}
        onClose={() => setMetricModal(null)}
        onCreate={async (input) => {
          await createMetric(input);
          showToast('Métrica criada');
          setMetricModal(null);
        }}
        onEdit={async (id, patch) => {
          await updateMetric(id, patch);
          showToast('Métrica atualizada');
          setMetricModal(null);
        }}
      />

      {/* Confirmação excluir métrica customizada */}
      <ConfirmDialog
        open={!!deletingMetric}
        title="Excluir métrica"
        danger
        confirmLabel="Excluir"
        message={
          deletingMetric ? (
            <p>
              Deseja excluir a métrica <strong>{deletingMetric.name}</strong>?
              {(counts.get(deletingMetric.id) ?? 0) > 0 && (
                <>
                  {' '}
                  Os <strong>{counts.get(deletingMetric.id)}</strong> registros vinculados também serão removidos.
                </>
              )}
            </p>
          ) : null
        }
        onCancel={() => setDeletingMetric(null)}
        onConfirm={() => {
          if (!deletingMetric) return;
          const id = deletingMetric.id;
          setDeletingMetric(null);
          void deleteMetric(id);
        }}
      />

      {/* Pré-visualização de importação de backup */}
      <ImportPreviewModal
        pending={pendingImport}
        busy={busyImport}
        onClose={() => setPendingImport(null)}
        onConfirm={handleConfirmImport}
      />
    </>
  );
}

const METRIC_FORM_ID = 'custom-metric-form';

function MetricFormModal({
  state,
  onClose,
  onCreate,
  onEdit,
}: {
  state: { mode: 'create' } | { mode: 'edit'; metric: MetricDefinition } | null;
  onClose: () => void;
  onCreate: (input: { name: string; category: MetricCategory; canonicalUnit: CanonicalUnit }) => Promise<void>;
  onEdit: (id: string, patch: { name: string; category: MetricCategory; canonicalUnit: CanonicalUnit }) => Promise<void>;
}) {
  return (
    <Modal
      open={!!state}
      onClose={onClose}
      title={state?.mode === 'edit' ? 'Editar métrica' : 'Nova métrica'}
      footer={
        <>
          <Button variant="secondary" className="flex-1" onClick={onClose}>
            {t.common.cancel}
          </Button>
          <Button variant="primary" className="flex-1" type="submit" form={METRIC_FORM_ID}>
            {t.common.save}
          </Button>
        </>
      }
    >
      {state && (
        <MetricFormInner
          key={state.mode === 'edit' ? state.metric.id : 'new'}
          initial={state.mode === 'edit' ? state.metric : null}
          onSubmit={async (values) => {
            if (state.mode === 'edit') await onEdit(state.metric.id, values);
            else await onCreate(values);
          }}
        />
      )}
    </Modal>
  );
}

function MetricFormInner({
  initial,
  onSubmit,
}: {
  initial: MetricDefinition | null;
  onSubmit: (values: { name: string; category: MetricCategory; canonicalUnit: CanonicalUnit }) => Promise<void>;
}) {
  const [name, setName] = useState(initial?.name ?? '');
  const [category, setCategory] = useState<MetricCategory>(initial?.category ?? 'circumference');
  const [canonicalUnit, setCanonicalUnit] = useState<CanonicalUnit>(initial?.canonicalUnit ?? 'cm');
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError('Informe um nome para a métrica.');
      return;
    }
    try {
      await onSubmit({ name: name.trim(), category, canonicalUnit });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível salvar.');
    }
  };

  return (
    <form id={METRIC_FORM_ID} onSubmit={handleSubmit} noValidate className="space-y-4">
      <div>
        <label htmlFor="cm-name" className={labelClass}>
          Nome
        </label>
        <input
          id="cm-name"
          type="text"
          maxLength={60}
          autoFocus
          className={cx(inputClass, 'mt-1.5')}
          placeholder="Ex.: Glúteo, Dobra abdominal…"
          value={name}
          onChange={(e) => {
            setName(e.target.value);
            setError(null);
          }}
        />
      </div>

      <div>
        <label htmlFor="cm-category" className={labelClass}>
          Categoria
        </label>
        <select
          id="cm-category"
          className={cx(inputClass, 'mt-1.5')}
          value={category}
          onChange={(e) => setCategory(e.target.value as MetricCategory)}
        >
          {CUSTOM_METRIC_CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {t.categories[c]}
            </option>
          ))}
        </select>
      </div>

      <div>
        <span className={labelClass}>Unidade</span>
        <SegmentedControl
          ariaLabel="Unidade da métrica"
          className="mt-1.5 w-full"
          value={canonicalUnit}
          onChange={setCanonicalUnit}
          options={UNITS.map((u) => ({ value: u, label: u }))}
        />
      </div>

      {error && (
        <p
          role="alert"
          className="rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-800 dark:bg-amber-950/60 dark:text-amber-200"
        >
          {error}
        </p>
      )}
    </form>
  );
}

function ImportPreviewModal({
  pending,
  busy,
  onClose,
  onConfirm,
}: {
  pending: { fileName: string; payload: BackupPayloadV1 } | null;
  busy: boolean;
  onClose: () => void;
  onConfirm: (mode: ImportMode) => Promise<void>;
}) {
  const [confirmReplace, setConfirmReplace] = useState(false);

  const activeMetricsCount = pending ? activeOnly(pending.payload.metrics).length : 0;
  const activeMeasurementsCount = pending ? activeOnly(pending.payload.measurements).length : 0;

  return (
    <Modal
      open={!!pending}
      onClose={() => {
        setConfirmReplace(false);
        onClose();
      }}
      title="Importar backup"
      footer={
        confirmReplace ? (
          <>
            <Button variant="secondary" className="flex-1" disabled={busy} onClick={() => setConfirmReplace(false)}>
              Voltar
            </Button>
            <Button
              variant="danger"
              className="flex-1"
              disabled={busy}
              onClick={() => {
                setConfirmReplace(false);
                void onConfirm('replace');
              }}
            >
              Confirmar substituição
            </Button>
          </>
        ) : (
          <>
            <Button variant="danger" className="flex-1" disabled={busy} onClick={() => setConfirmReplace(true)}>
              Substituir tudo
            </Button>
            <Button variant="primary" className="flex-1" disabled={busy} onClick={() => void onConfirm('merge')}>
              Mesclar dados
            </Button>
          </>
        )
      }
    >
      {pending && (
        <div className="space-y-3 text-sm">
          <div className="rounded-xl bg-slate-50 p-3 dark:bg-slate-800/60">
            <p className="truncate font-medium">{pending.fileName}</p>
            <p className="num mt-1 text-xs text-slate-500 dark:text-slate-400">
              Exportado em {formatDateTime(pending.payload.exportedAt)}
            </p>
            <p className="num mt-1 text-xs text-slate-600 dark:text-slate-300">
              {activeMetricsCount} métricas · {activeMeasurementsCount}{' '}
              {activeMeasurementsCount === 1 ? 'registro ativo' : 'registros ativos'}
            </p>
          </div>

          {confirmReplace ? (
            <p className="rounded-xl bg-rose-50 p-3 text-rose-800 dark:bg-rose-950/50 dark:text-rose-200">
              <strong>Atenção:</strong> todos os dados atuais deste dispositivo serão apagados e substituídos pelo
              conteúdo do backup.
            </p>
          ) : (
            <ul className="space-y-1.5 text-xs text-slate-600 dark:text-slate-300">
              <li>
                <strong>Mesclar (recomendado):</strong> adiciona registros novos e mantém sempre a versão mais recente
                em caso de conflito.
              </li>
              <li>
                <strong>Substituir tudo:</strong> limpa a base local e restaura exatamente o arquivo escolhido.
              </li>
            </ul>
          )}
        </div>
      )}
    </Modal>
  );
}
