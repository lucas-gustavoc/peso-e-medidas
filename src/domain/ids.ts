import type { SyncStatus } from './models';

/** Gera um UUID v4 (usa `crypto.randomUUID` quando disponível). */
export function generateId(): string {
  const c = globalThis.crypto;
  if (c && typeof c.randomUUID === 'function') {
    return c.randomUUID();
  }
  const bytes = new Uint8Array(16);
  if (c && typeof c.getRandomValues === 'function') {
    c.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256);
  }
  bytes[6] = (bytes[6] & 0x0f) | 0x40; // versão 4
  bytes[8] = (bytes[8] & 0x3f) | 0x80; // variante RFC 4122
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

/** Timestamp atual em UTC ISO-8601. */
export function nowIso(): string {
  return new Date().toISOString();
}

/**
 * Próximo status de sincronização após uma modificação local:
 * registros já sincronizados passam a "pendentes"; os demais continuam "locais".
 */
export function nextSyncStatus(current: SyncStatus): SyncStatus {
  return current === 'synced' ? 'pending' : current;
}
