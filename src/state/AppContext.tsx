import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { createBackupPayload, generateMeasurementsCsv } from '../domain/backup';
import { toLocalDateInputValue } from '../domain/formatters';
import type {
  AppSettings,
  BackupPayloadV1,
  ImportMode,
  ImportResult,
  MeasurementEntry,
  MetricDefinition,
} from '../domain/models';
import { t } from '../i18n/ptBR';
import { getFileAdapter } from '../platform/fileAdapter';
import { createDexieRepositories } from '../repositories/dexieRepositories';
import type { MeasurementPatch, MetricPatch, NewMetricInput, NewSessionInput, Repositories } from '../repositories/interfaces';

export interface ToastAction {
  label: string;
  onClick: () => void;
}

export interface ToastState {
  id: number;
  message: string;
  action?: ToastAction;
}

export interface AppContextValue {
  metrics: MetricDefinition[];
  measurements: MeasurementEntry[];
  settings: AppSettings;
  resolvedTheme: 'light' | 'dark';

  quickEntryOpen: boolean;
  openQuickEntry: () => void;
  closeQuickEntry: () => void;

  addSession: (input: NewSessionInput) => Promise<void>;
  updateMeasurement: (id: string, patch: MeasurementPatch) => Promise<void>;
  deleteMeasurement: (id: string) => Promise<void>;

  createMetric: (input: NewMetricInput) => Promise<MetricDefinition>;
  updateMetric: (id: string, patch: MetricPatch) => Promise<void>;
  moveMetric: (id: string, direction: 'up' | 'down') => Promise<void>;
  deleteMetric: (id: string) => Promise<void>;

  updateSettings: (patch: Partial<Omit<AppSettings, 'userId' | 'schemaVersion'>>) => Promise<void>;

  exportBackupJson: () => Promise<void>;
  exportCsv: () => Promise<void>;
  importBackup: (payload: BackupPayloadV1, mode: ImportMode) => Promise<ImportResult>;

  toast: ToastState | null;
  showToast: (message: string, action?: ToastAction) => void;
  dismissToast: () => void;
}

const AppContext = createContext<AppContextValue | null>(null);

const THEME_STORAGE_KEY = 'wt-theme';
const THEME_COLORS = { light: '#f8fafc', dark: '#020617' } as const;

function getSystemDark(): boolean {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function'
    ? window.matchMedia('(prefers-color-scheme: dark)').matches
    : false;
}

interface AppProviderProps {
  children: ReactNode;
  /** Permite injetar outra implementação (testes, SQLite no Android, sync). */
  repositories?: Repositories;
}

export function AppProvider({ children, repositories }: AppProviderProps) {
  const repos = useMemo(() => repositories ?? createDexieRepositories(), [repositories]);

  const [ready, setReady] = useState(false);
  const [initError, setInitError] = useState<string | null>(null);
  const [metrics, setMetrics] = useState<MetricDefinition[]>([]);
  const [measurements, setMeasurements] = useState<MeasurementEntry[]>([]);
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [quickEntryOpen, setQuickEntryOpen] = useState(false);
  const [toast, setToast] = useState<ToastState | null>(null);
  const [systemDark, setSystemDark] = useState(getSystemDark);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const reloadMetrics = useCallback(async () => setMetrics(await repos.metrics.list()), [repos]);
  const reloadMeasurements = useCallback(async () => setMeasurements(await repos.measurements.list()), [repos]);
  const reloadAll = useCallback(async () => {
    const [m, e, s] = await Promise.all([repos.metrics.list(), repos.measurements.list(), repos.settings.get()]);
    setMetrics(m);
    setMeasurements(e);
    setSettings(s);
  }, [repos]);

  // Inicialização: perfil local + catálogo padrão + carga dos dados.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        await repos.initialize();
        if (!cancelled) {
          await reloadAll();
          setReady(true);
        }
      } catch (err) {
        console.error(err);
        if (!cancelled) {
          setInitError(
            'Não foi possível acessar o armazenamento local do navegador. Verifique se o modo privado ou bloqueios de armazenamento estão ativos.',
          );
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [repos, reloadAll]);

  // ---------------------------------------------------------------- Tema
  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const listener = (e: MediaQueryListEvent) => setSystemDark(e.matches);
    mq.addEventListener?.('change', listener);
    return () => mq.removeEventListener?.('change', listener);
  }, []);

  const themePref = settings?.theme ?? 'system';
  const resolvedTheme: 'light' | 'dark' = themePref === 'system' ? (systemDark ? 'dark' : 'light') : themePref;

  useEffect(() => {
    document.documentElement.classList.toggle('dark', resolvedTheme === 'dark');
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', THEME_COLORS[resolvedTheme]);
    try {
      localStorage.setItem(THEME_STORAGE_KEY, themePref);
    } catch {
      /* armazenamento indisponível: ignora */
    }
  }, [resolvedTheme, themePref]);

  // ---------------------------------------------------------------- Toast
  const dismissToast = useCallback(() => {
    if (toastTimer.current) clearTimeout(toastTimer.current);
    setToast(null);
  }, []);

  const showToast = useCallback((message: string, action?: ToastAction) => {
    if (toastTimer.current) clearTimeout(toastTimer.current);
    setToast({ id: Date.now(), message, action });
    toastTimer.current = setTimeout(() => setToast(null), action ? 6000 : 3500);
  }, []);

  useEffect(() => () => {
    if (toastTimer.current) clearTimeout(toastTimer.current);
  }, []);

  // ------------------------------------------------------------- Medições
  const addSession = useCallback(
    async (input: NewSessionInput) => {
      const saved = await repos.measurements.addSession(input);
      await reloadMeasurements();
      showToast(t.messages.entrySaved(saved.length));
    },
    [repos, reloadMeasurements, showToast],
  );

  const updateMeasurement = useCallback(
    async (id: string, patch: MeasurementPatch) => {
      await repos.measurements.update(id, patch);
      await reloadMeasurements();
      showToast(t.messages.entryUpdated);
    },
    [repos, reloadMeasurements, showToast],
  );

  const deleteMeasurement = useCallback(
    async (id: string) => {
      await repos.measurements.softDelete(id);
      await reloadMeasurements();
      showToast(t.messages.entryDeleted, {
        label: t.common.undo,
        onClick: () => {
          void repos.measurements.restore(id).then(reloadMeasurements);
        },
      });
    },
    [repos, reloadMeasurements, showToast],
  );

  // ------------------------------------------------------------- Métricas
  const createMetric = useCallback(
    async (input: NewMetricInput) => {
      const metric = await repos.metrics.create(input);
      await reloadMetrics();
      return metric;
    },
    [repos, reloadMetrics],
  );

  const updateMetric = useCallback(
    async (id: string, patch: MetricPatch) => {
      await repos.metrics.update(id, patch);
      await reloadMetrics();
    },
    [repos, reloadMetrics],
  );

  const moveMetric = useCallback(
    async (id: string, direction: 'up' | 'down') => {
      const metric = metrics.find((m) => m.id === id);
      if (!metric) return;
      const sameCategory = metrics
        .filter((m) => m.category === metric.category)
        .sort((a, b) => a.sortOrder - b.sortOrder);
      const index = sameCategory.findIndex((m) => m.id === id);
      const neighbor = sameCategory[direction === 'up' ? index - 1 : index + 1];
      if (!neighbor) return;
      await repos.metrics.swapOrder(metric.id, neighbor.id);
      await reloadMetrics();
    },
    [metrics, repos, reloadMetrics],
  );

  const deleteMetric = useCallback(
    async (id: string) => {
      await repos.metrics.softDelete(id);
      await Promise.all([reloadMetrics(), reloadMeasurements()]);
      showToast('Métrica excluída');
    },
    [repos, reloadMetrics, reloadMeasurements, showToast],
  );

  // -------------------------------------------------------- Configurações
  const updateSettings = useCallback(
    async (patch: Partial<Omit<AppSettings, 'userId' | 'schemaVersion'>>) => {
      setSettings((prev) => (prev ? { ...prev, ...patch } : prev)); // atualização otimista
      setSettings(await repos.settings.update(patch));
    },
    [repos],
  );

  // --------------------------------------------------------------- Backup
  const exportBackupJson = useCallback(async () => {
    const data = await repos.backup.exportAll();
    const payload = createBackupPayload(data.settings, data.metrics, data.measurements);
    const fileName = `peso-e-medidas-backup-${toLocalDateInputValue(new Date())}.json`;
    await getFileAdapter().saveTextFile(fileName, JSON.stringify(payload, null, 2), 'application/json');
    setSettings(await repos.settings.update({ lastBackupAt: new Date().toISOString() }));
    showToast('Backup exportado');
  }, [repos, showToast]);

  const exportCsv = useCallback(async () => {
    const csv = generateMeasurementsCsv(metrics, measurements);
    const fileName = `peso-e-medidas-${toLocalDateInputValue(new Date())}.csv`;
    await getFileAdapter().saveTextFile(fileName, csv, 'text/csv;charset=utf-8');
    showToast('Planilha exportada');
  }, [metrics, measurements, showToast]);

  const importBackup = useCallback(
    async (payload: BackupPayloadV1, mode: ImportMode) => {
      const result = await repos.backup.importBackup(payload, mode);
      await reloadAll();
      return result;
    },
    [repos, reloadAll],
  );

  const value = useMemo<AppContextValue | null>(
    () =>
      settings
        ? {
            metrics,
            measurements,
            settings,
            resolvedTheme,
            quickEntryOpen,
            openQuickEntry: () => setQuickEntryOpen(true),
            closeQuickEntry: () => setQuickEntryOpen(false),
            addSession,
            updateMeasurement,
            deleteMeasurement,
            createMetric,
            updateMetric,
            moveMetric,
            deleteMetric,
            updateSettings,
            exportBackupJson,
            exportCsv,
            importBackup,
            toast,
            showToast,
            dismissToast,
          }
        : null,
    [
      metrics,
      measurements,
      settings,
      resolvedTheme,
      quickEntryOpen,
      addSession,
      updateMeasurement,
      deleteMeasurement,
      createMetric,
      updateMetric,
      moveMetric,
      deleteMetric,
      updateSettings,
      exportBackupJson,
      exportCsv,
      importBackup,
      toast,
      showToast,
      dismissToast,
    ],
  );

  if (initError) {
    return (
      <div className="flex min-h-dvh items-center justify-center p-6 text-center">
        <div className="max-w-sm space-y-2">
          <p className="text-lg font-semibold">Ops! Algo deu errado.</p>
          <p className="text-sm text-slate-600 dark:text-slate-400">{initError}</p>
        </div>
      </div>
    );
  }

  if (!ready || !value) {
    return (
      <div className="flex min-h-dvh items-center justify-center text-sm text-slate-500" role="status">
        {t.common.loading}
      </div>
    );
  }

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp deve ser usado dentro de <AppProvider>.');
  return ctx;
}
