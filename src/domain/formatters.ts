import type { CanonicalUnit } from './models';

/**
 * Formatação e parsing centralizados (PT-BR, sistema métrico).
 * Toda exibição de números e datas passa por aqui, o que facilita
 * suportar outros idiomas e unidades (lb/in) no futuro.
 */

export const LOCALE = 'pt-BR';

const MAX_VALUE = 10000;

/**
 * Converte texto digitado pelo usuário em número.
 * Aceita vírgula ou ponto como separador decimal (e separador de milhar quando ambos aparecem).
 * Retorna `null` para entradas vazias, inválidas, não positivas ou absurdamente grandes.
 */
export function parseLocaleNumber(raw: string): number | null {
  if (typeof raw !== 'string') return null;
  let s = raw.trim().replace(/\s+/g, '');
  if (s === '') return null;

  const lastComma = s.lastIndexOf(',');
  const lastDot = s.lastIndexOf('.');
  if (lastComma !== -1 && lastDot !== -1) {
    // O separador que aparece por último é o decimal; o outro é de milhar.
    if (lastComma > lastDot) {
      s = s.replace(/\./g, '').replace(',', '.');
    } else {
      s = s.replace(/,/g, '');
    }
  } else {
    s = s.replace(',', '.');
  }

  if (!/^(\d+(\.\d*)?|\.\d+)$/.test(s)) return null;
  const n = Number(s);
  if (!Number.isFinite(n) || n <= 0 || n >= MAX_VALUE) return null;
  return n;
}

const numberFormatters = new Map<string, Intl.NumberFormat>();

function getNumberFormatter(minFraction: number, maxFraction: number): Intl.NumberFormat {
  const key = `${minFraction}-${maxFraction}`;
  let f = numberFormatters.get(key);
  if (!f) {
    f = new Intl.NumberFormat(LOCALE, {
      minimumFractionDigits: minFraction,
      maximumFractionDigits: maxFraction,
    });
    numberFormatters.set(key, f);
  }
  return f;
}

/** Formata um número com 1–2 casas decimais (ex.: 82,4 / 82,35). */
export function formatNumber(value: number, minFraction = 1, maxFraction = 2): string {
  return getNumberFormatter(minFraction, maxFraction).format(value);
}

/** Rótulo da unidade para exibição. */
export function unitLabel(unit: CanonicalUnit): string {
  return unit;
}

function withUnit(num: string, unit: CanonicalUnit): string {
  return unit === '%' ? `${num}%` : `${num} ${unitLabel(unit)}`;
}

/** Formata o valor de uma métrica com a unidade (ex.: "82,4 kg", "22,5%"). */
export function formatMetricValue(value: number, unit: CanonicalUnit): string {
  return withUnit(formatNumber(value), unit);
}

const EPSILON = 0.005;

/** Arredonda para evitar ruído de ponto flutuante em variações (ex.: 0.30000000004). */
export function roundDelta(delta: number): number {
  const r = Math.round(delta * 100) / 100;
  return Math.abs(r) < EPSILON ? 0 : r;
}

/**
 * Formata uma variação de forma neutra, sempre com sinal explícito.
 * Ex.: "+1,2 kg (+1,6%)", "-0,5 cm (-0,6%)", "0,0 kg".
 */
export function formatDelta(delta: number, unit: CanonicalUnit, pct?: number | null): string {
  const d = roundDelta(delta);
  const sign = d > 0 ? '+' : d < 0 ? '-' : '';
  let out = withUnit(`${sign}${formatNumber(Math.abs(d))}`, unit);
  if (pct !== undefined && pct !== null && Number.isFinite(pct) && d !== 0) {
    out += ` (${formatSignedPercent(pct)})`;
  }
  return out;
}

/** Percentual com sinal explícito e 1 casa decimal (ex.: "+1,6%", "-0,6%", "0,0%"). */
export function formatSignedPercent(pct: number): string {
  const p = Math.round(pct * 10) / 10;
  const sign = p > 0 ? '+' : p < 0 ? '-' : '';
  return `${sign}${formatNumber(Math.abs(p), 1, 1)}%`;
}

/** Valor numérico em texto para preencher campos de edição (ex.: "82,4"). */
export function formatInputNumber(value: number): string {
  return getNumberFormatter(0, 2).format(value).replace(/\./g, '');
}

// ---------------------------------------------------------------- Datas

const dateShortFmt = new Intl.DateTimeFormat(LOCALE, { day: '2-digit', month: '2-digit', year: 'numeric' });
const dateTimeFmt = new Intl.DateTimeFormat(LOCALE, {
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
});
const timeFmt = new Intl.DateTimeFormat(LOCALE, { hour: '2-digit', minute: '2-digit' });
const dayHeadingFmt = new Intl.DateTimeFormat(LOCALE, {
  weekday: 'short',
  day: 'numeric',
  month: 'short',
  year: 'numeric',
});
const dayMonthFmt = new Intl.DateTimeFormat(LOCALE, { day: '2-digit', month: '2-digit' });
const monthYearFmt = new Intl.DateTimeFormat(LOCALE, { month: 'short', year: '2-digit' });

const toDate = (v: string | number | Date) => (v instanceof Date ? v : new Date(v));

/** "17/12/2026" */
export function formatDateShort(v: string | number | Date): string {
  return dateShortFmt.format(toDate(v));
}

/** "17/12/2026, 15:00" */
export function formatDateTime(v: string | number | Date): string {
  return dateTimeFmt.format(toDate(v));
}

/** "15:00" */
export function formatTime(v: string | number | Date): string {
  return timeFmt.format(toDate(v));
}

/** "qui., 17 de dez. de 2026" */
export function formatDayHeading(v: string | number | Date): string {
  return dayHeadingFmt.format(toDate(v));
}

/** "17/12" */
export function formatDayMonth(v: string | number | Date): string {
  return dayMonthFmt.format(toDate(v));
}

/** "dez. de 26" */
export function formatMonthYear(v: string | number | Date): string {
  return monthYearFmt.format(toDate(v));
}

const pad = (n: number) => String(n).padStart(2, '0');

/** Valor para `<input type="datetime-local">` no fuso local: "2026-12-17T15:00". */
export function toLocalDateTimeInputValue(v: string | number | Date): string {
  const d = toDate(v);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** Converte o valor de `<input type="datetime-local">` (hora local) para UTC ISO-8601. */
export function fromLocalDateTimeInputValue(value: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$/.test(value)) return null;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

/** Valor para `<input type="date">` no fuso local: "2026-12-17". */
export function toLocalDateInputValue(v: string | number | Date): string {
  const d = toDate(v);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** Chave do dia local (YYYY-MM-DD) para agrupamentos. */
export const localDateKey = toLocalDateInputValue;

/** Fim do dia local (23:59:59.999) de uma data "YYYY-MM-DD", em milissegundos. */
export function endOfLocalDay(dateStr: string): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr);
  if (!m) return null;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 23, 59, 59, 999);
  return Number.isNaN(d.getTime()) ? null : d.getTime();
}
