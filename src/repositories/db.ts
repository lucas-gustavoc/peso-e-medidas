import Dexie, { type EntityTable } from 'dexie';
import type { AppSettings, MeasurementEntry, MetricDefinition } from '../domain/models';

export interface SettingsRow extends AppSettings {
  key: 'app';
}

export type WeightTrackerDB = Dexie & {
  metrics: EntityTable<MetricDefinition, 'id'>;
  measurements: EntityTable<MeasurementEntry, 'id'>;
  settings: EntityTable<SettingsRow, 'key'>;
};

export const DB_NAME = 'peso-e-medidas';

/**
 * Cria a instância do IndexedDB.
 * Observação: booleanos e `null` não são indexáveis no IndexedDB, por isso
 * campos como `isActive` e `deletedAt` são filtrados em memória.
 */
export function createDatabase(name: string = DB_NAME): WeightTrackerDB {
  const db = new Dexie(name) as WeightTrackerDB;
  db.version(1).stores({
    metrics: 'id, slug, category, sortOrder, updatedAt, syncStatus',
    measurements: 'id, metricId, sessionId, recordedAt, [metricId+recordedAt], updatedAt, syncStatus',
    settings: 'key',
  });
  return db;
}

let defaultDb: WeightTrackerDB | null = null;

export function getDefaultDatabase(): WeightTrackerDB {
  if (!defaultDb) defaultDb = createDatabase();
  return defaultDb;
}
