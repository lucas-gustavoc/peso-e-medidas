import type {
  AppSettings,
  BackupPayloadV1,
  CanonicalUnit,
  ImportMode,
  ImportResult,
  MeasurementEntry,
  MetricCategory,
  MetricDefinition,
} from '../domain/models';

/**
 * Contratos da camada de persistência. A UI depende apenas destas interfaces,
 * o que permite trocar o armazenamento (IndexedDB, SQLite no Android) ou
 * acoplar um motor de sincronização sem alterar telas e regras de negócio.
 */

export interface NewMetricInput {
  name: string;
  category: MetricCategory;
  canonicalUnit: CanonicalUnit;
}

export type MetricPatch = Partial<Pick<MetricDefinition, 'name' | 'isActive' | 'sortOrder' | 'category' | 'canonicalUnit'>>;

export interface MetricRepository {
  /** Métricas não excluídas, ordenadas por `sortOrder`. */
  list(): Promise<MetricDefinition[]>;
  create(input: NewMetricInput): Promise<MetricDefinition>;
  update(id: string, patch: MetricPatch): Promise<void>;
  /** Troca a ordem de duas métricas. */
  swapOrder(idA: string, idB: string): Promise<void>;
  /** Exclui logicamente uma métrica customizada e seus registros. */
  softDelete(id: string): Promise<void>;
}

export interface NewSessionInput {
  recordedAt: string;
  note: string | null;
  values: { metricId: string; value: number }[];
}

export type MeasurementPatch = Partial<Pick<MeasurementEntry, 'value' | 'recordedAt' | 'note'>>;

export interface MeasurementRepository {
  /** Registros não excluídos. */
  list(): Promise<MeasurementEntry[]>;
  /** Salva várias medidas de uma vez (mesmo `sessionId`), cada uma como registro independente. */
  addSession(input: NewSessionInput): Promise<MeasurementEntry[]>;
  update(id: string, patch: MeasurementPatch): Promise<void>;
  softDelete(id: string): Promise<void>;
  restore(id: string): Promise<void>;
}

export interface SettingsRepository {
  get(): Promise<AppSettings>;
  update(patch: Partial<Omit<AppSettings, 'userId' | 'schemaVersion'>>): Promise<AppSettings>;
}

export interface BackupRepository {
  /** Todos os dados, inclusive tombstones (para propagar exclusões). */
  exportAll(): Promise<{ settings: AppSettings; metrics: MetricDefinition[]; measurements: MeasurementEntry[] }>;
  importBackup(payload: BackupPayloadV1, mode: ImportMode): Promise<ImportResult>;
}

export interface Repositories {
  /** Cria o perfil local e o catálogo padrão (idempotente). */
  initialize(): Promise<void>;
  metrics: MetricRepository;
  measurements: MeasurementRepository;
  settings: SettingsRepository;
  backup: BackupRepository;
}
