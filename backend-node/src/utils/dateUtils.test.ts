import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getFullYear, getMonthRange, previousMonth } from './dateUtils';

describe('getMonthRange', () => {
  beforeEach(() => {
    // Fijamos "hoy" en junio de 2025 para que los valores por defecto sean deterministas
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2025, 5, 15));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('devuelve el primer y último instante del mes pedido', () => {
    const { firstDay, lastDay } = getMonthRange(2024, 3);

    expect(firstDay).toEqual(new Date(2024, 2, 1));
    expect(lastDay).toEqual(new Date(2024, 2, 31, 23, 59, 59, 999));
  });

  it('tiene en cuenta los años bisiestos', () => {
    const { lastDay } = getMonthRange(2024, 2);

    expect(lastDay.getDate()).toBe(29);
  });

  it('usa el año actual si no se indica', () => {
    const { firstDay } = getMonthRange(0, 3);

    expect(firstDay.getFullYear()).toBe(2025);
  });

  it('usa el mes actual si no se indica', () => {
    expect(getMonthRange(2024, 0).firstDay).toEqual(new Date(2024, 5, 1));
    expect(getMonthRange(2024, NaN).firstDay).toEqual(new Date(2024, 5, 1));
  });

  it('devuelve enero cuando se pide el mes 1', () => {
    const { firstDay } = getMonthRange(2024, 1);

    expect(firstDay).toEqual(new Date(2024, 0, 1));
  });
});

describe('getFullYear', () => {
  it('devuelve el rango completo del año', () => {
    const { firstDay, lastDay } = getFullYear(2024);

    expect(firstDay).toEqual(new Date(2024, 0, 1));
    expect(lastDay).toEqual(new Date(2024, 11, 31, 23, 59, 59, 999));
  });
});

describe('previousMonth', () => {
  it.each([
    [5, 2026, { month: 4, year: 2026 }],
    [12, 2026, { month: 11, year: 2026 }],
    [1, 2026, { month: 12, year: 2025 }],
  ])('el anterior a %s/%s es %o', (month, year, expected) => {
    expect(previousMonth(month, year)).toEqual(expected);
  });
});
