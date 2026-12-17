import { describe, expect, it } from 'vitest';
import {
  formatDelta,
  formatMetricValue,
  formatSignedPercent,
  fromLocalDateTimeInputValue,
  parseLocaleNumber,
  toLocalDateTimeInputValue,
} from './formatters';

describe('parseLocaleNumber', () => {
  it('aceita vírgula e ponto como separador decimal', () => {
    expect(parseLocaleNumber('82,4')).toBe(82.4);
    expect(parseLocaleNumber('82.45')).toBe(82.45);
    expect(parseLocaleNumber(' 75 ')).toBe(75);
    expect(parseLocaleNumber('1.234,5')).toBe(1234.5);
    expect(parseLocaleNumber('1,234.5')).toBe(1234.5);
  });

  it('rejeita entradas vazias, negativas, zero ou inválidas', () => {
    expect(parseLocaleNumber('')).toBeNull();
    expect(parseLocaleNumber('   ')).toBeNull();
    expect(parseLocaleNumber('0')).toBeNull();
    expect(parseLocaleNumber('-70,5')).toBeNull();
    expect(parseLocaleNumber('abc')).toBeNull();
    expect(parseLocaleNumber('12,3,4')).toBeNull();
    expect(parseLocaleNumber('10000')).toBeNull();
  });
});

describe('formatters neutros', () => {
  it('formata valores métricos em PT-BR', () => {
    expect(formatMetricValue(82.4, 'kg')).toBe('82,4 kg');
    expect(formatMetricValue(91.25, 'cm')).toBe('91,25 cm');
    expect(formatMetricValue(18.5, '%')).toBe('18,5%');
  });

  it('formata variações neutras com sinal explícito', () => {
    expect(formatDelta(1.2, 'kg', 1.6)).toBe('+1,2 kg (+1,6%)');
    expect(formatDelta(-0.5, 'cm', -0.6)).toBe('-0,5 cm (-0,6%)');
    expect(formatDelta(0, 'kg', 0)).toBe('0,0 kg');
    expect(formatDelta(0.0001, 'kg', 0)).toBe('0,0 kg');
    expect(formatSignedPercent(-2.34)).toBe('-2,3%');
    expect(formatSignedPercent(1.26)).toBe('+1,3%');
  });

  it('converte data/hora local ida e volta preservando o minuto', () => {
    const sample = '2026-06-15T10:30';
    const iso = fromLocalDateTimeInputValue(sample);
    expect(iso).not.toBeNull();
    expect(toLocalDateTimeInputValue(iso!)).toBe(sample);
    expect(fromLocalDateTimeInputValue('invalido')).toBeNull();
  });
});
