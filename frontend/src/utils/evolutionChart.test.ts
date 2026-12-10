import type { Evolution } from '../models/overview';
import {
  buildEvolutionData,
  formatEuro,
  formatPercent,
  lastVisibleMonth,
  SERIES_LABELS,
} from './evolutionChart';

const MONTHS = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];

// Misma forma que devuelve el backend: 12 entradas de cada serie, una serie detrás de otra
const fullYear = (
  income: number[],
  expense: number[],
  provision: number[] = [],
  saving: number[] = []
): Evolution[] =>
  (
    [
      ['income', income],
      ['expense', expense],
      ['provision', provision],
      ['saving', saving],
    ] as const
  ).flatMap(([type, values]) => MONTHS.map((month, i) => ({ month, type, value: values[i] ?? 0 })));

const MAR_2026 = new Date(2026, 2, 15);

describe('lastVisibleMonth', () => {
  it('muestra todo un año pasado', () => {
    expect(lastVisibleMonth(2025, MAR_2026)).toBe(12);
  });

  it('corta el año en curso en el mes actual', () => {
    expect(lastVisibleMonth(2026, MAR_2026)).toBe(3);
  });

  it('no muestra ningún mes de un año futuro', () => {
    expect(lastVisibleMonth(2027, MAR_2026)).toBe(0);
  });
});

describe('buildEvolutionData', () => {
  it('genera barras de ingresos, gasto total (gastos + apartado) y ahorro con su grupo', () => {
    const { columns } = buildEvolutionData(fullYear([1000], [400], [200], [150]), 2025, MAR_2026);

    expect(columns).toHaveLength(48);
    expect(columns.slice(0, 4)).toEqual([
      { month: 'Ene', monthNumber: 1, group: 'income', series: SERIES_LABELS.income, value: 1000 },
      {
        month: 'Ene',
        monthNumber: 1,
        group: 'spending',
        series: SERIES_LABELS.expense,
        value: 400,
      },
      {
        month: 'Ene',
        monthNumber: 1,
        group: 'spending',
        series: SERIES_LABELS.provision,
        value: 200,
      },
      { month: 'Ene', monthNumber: 1, group: 'saving', series: SERIES_LABELS.saving, value: 150 },
    ]);
    expect(columns[columns.length - 1]).toMatchObject({ month: 'Dic', monthNumber: 12 });
  });

  it('calcula la tasa de ahorro (ahorro / ingresos) de cada mes y omite los meses sin ingresos', () => {
    const { savingsRate } = buildEvolutionData(
      fullYear([1000, 0, 2000], [400, 100, 500], [], [250, 50, 0]),
      2025,
      MAR_2026
    );

    expect(savingsRate.slice(0, 2)).toEqual([
      { month: 'Ene', monthNumber: 1, value: 25 },
      { month: 'Mar', monthNumber: 3, value: 0 },
    ]);
  });

  it('no dibuja los meses futuros del año en curso', () => {
    const { columns, savingsRate } = buildEvolutionData(fullYear([1, 1, 1, 1], []), 2026, MAR_2026);

    expect(savingsRate.map((r) => r.month)).toEqual(['Ene', 'Feb', 'Mar']);
    expect(columns).toHaveLength(12);
  });

  it('devuelve datos vacíos para un año futuro o sin evolución', () => {
    expect(buildEvolutionData(fullYear([1], [1]), 2027, MAR_2026)).toEqual({
      columns: [],
      savingsRate: [],
    });
    expect(buildEvolutionData([], 2025, MAR_2026)).toEqual({ columns: [], savingsRate: [] });
  });

  it('no redondea los importes (el formato se aplica al mostrarlos)', () => {
    const { columns } = buildEvolutionData(fullYear([], [20.456]), 2025, MAR_2026);

    expect(columns[1].value).toBe(20.456);
  });

  it('no depende del orden de las entradas ni de los nombres de los meses', () => {
    const evolution: Evolution[] = [
      { month: 'Jan', type: 'saving', value: 30 },
      { month: 'Jan', type: 'income', value: 100 },
      { month: 'Feb', type: 'income', value: 50 },
    ];

    expect(buildEvolutionData(evolution, 2025, MAR_2026).savingsRate).toEqual([
      { month: 'Jan', monthNumber: 1, value: 30 },
      { month: 'Feb', monthNumber: 2, value: 0 },
    ]);
  });
});

describe('formatEuro', () => {
  it('formatea con hasta 2 decimales, coma de miles y símbolo del euro', () => {
    expect(formatEuro(1234.5)).toBe('1,234.5€');
    expect(formatEuro(20.456)).toBe('20.46€');
    expect(formatEuro(-300)).toBe('-300€');
    expect(formatEuro(null)).toBe('0€');
  });
});

describe('formatPercent', () => {
  it('formatea con hasta 1 decimal y el símbolo de porcentaje', () => {
    expect(formatPercent(25)).toBe('25%');
    expect(formatPercent(33.333)).toBe('33.3%');
    expect(formatPercent(0)).toBe('0%');
  });
});
