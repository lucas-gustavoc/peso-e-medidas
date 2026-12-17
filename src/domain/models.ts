/**
 * Modelos de domínio do aplicativo.
 *
 * Todas as entidades persistidas e sincronizáveis estendem `SyncEntity`,
 * seguindo o padrão offline-first agnóstico de provedor:
 *  - `id` gerado no cliente (UUID v4) para evitar colisões entre dispositivos;
 *  - timestamps em UTC ISO-8601;
 *  - exclusão lógica (`deletedAt`) para propagar remoções entre dispositivos;
 *  - `syncStatus` para que um futuro motor de sincronização saiba o que enviar.
 */

export type SyncStatus = 'local' | 'pending' | 'synced';

export interface SyncEntity {
  id: string;
  userId: string;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
  syncStatus: SyncStatus;
}

export type MetricCategory = 'weight' | 'circumference' | 'body_composition' | 'custom';

/** Unidades canônicas de armazenamento. A conversão para lb/in fica na camada de apresentação. */
export type CanonicalUnit = 'kg' | 'cm' | '%';

export interface MetricDefinition extends SyncEntity {
  /** Identificador estável para métricas do catálogo padrão (ex.: 'weight', 'waist'). */
  slug: string | null;
  name: string;
  category: MetricCategory;
  canonicalUnit: CanonicalUnit;
  isSystem: boolean;
  /** Exibida no formulário de registro rápido. */
  isActive: boolean;
  sortOrder: number;
}

export interface MeasurementEntry extends SyncEntity {
  metricId: string;
  /** Agrupa medições salvas juntas (apenas para exibição). */
  sessionId: string | null;
  /** Data/hora da medição em UTC ISO-8601. */
  recordedAt: string;
  /** Valor na unidade canônica da métrica. */
  value: number;
  note: string | null;
}

export type ThemePreference = 'system' | 'light' | 'dark';
export type PeriodFilter = '7d' | '30d' | '90d' | '1y' | 'all';
export type UnitSystem = 'metric';
export type AppLocale = 'pt-BR';

export interface AppSettings {
  userId: string;
  theme: ThemePreference;
  locale: AppLocale;
  unitSystem: UnitSystem;
  defaultPeriod: PeriodFilter;
  showTrendLine: boolean;
  schemaVersion: number;
  lastBackupAt: string | null;
}

/** Valor pontual de uma métrica, usado em resumos e comparativos. */
export interface ValuePoint {
  value: number;
  recordedAt: string;
}

export interface MetricSummary {
  count: number;
  first: ValuePoint;
  latest: ValuePoint;
  /** latest - first (no período). */
  delta: number;
  /** Variação percentual em relação ao primeiro valor; null se não calculável. */
  deltaPct: number | null;
  min: number;
  max: number;
  average: number;
}

export interface ChartPoint {
  id: string;
  timestamp: number;
  recordedAt: string;
  value: number;
  trend: number;
  note: string | null;
}

export interface ComparisonRow {
  metric: MetricDefinition;
  a: ValuePoint | null;
  b: ValuePoint | null;
  delta: number | null;
  deltaPct: number | null;
}

export type ComparisonMode = 'first-vs-latest' | 'custom-dates';

export interface BackupPayloadV1 {
  app: string;
  schemaVersion: number;
  exportedAt: string;
  userId: string;
  settings: Pick<AppSettings, 'theme' | 'defaultPeriod' | 'showTrendLine' | 'locale' | 'unitSystem'>;
  metrics: MetricDefinition[];
  measurements: MeasurementEntry[];
}

export type ImportMode = 'merge' | 'replace';

export interface ImportResult {
  mode: ImportMode;
  metricsAdded: number;
  metricsUpdated: number;
  measurementsAdded: number;
  measurementsUpdated: number;
  skipped: number;
}
