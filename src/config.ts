/** Configurações gerais do aplicativo (nome de exibição etc.). */
export const APP_NAME = 'Peso & Medidas';

/** Versão atual do esquema de dados local / backup. */
export const SCHEMA_VERSION = 1;

/** Identificador do formato de backup gerado por este app. */
export const BACKUP_APP_ID = 'peso-e-medidas';

/** Dias sem backup após os quais o lembrete é exibido. */
export const BACKUP_REMINDER_DAYS = 30;

/** Fator de suavização da média móvel exponencial (linha de tendência). */
export const TREND_EMA_ALPHA = 0.3;
