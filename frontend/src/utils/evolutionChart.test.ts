import type { Evolution } from '../models/overview';
import {
  amountDomain,
  buildEvolutionData,
  formatEuro,
  lastVisibleMonth,
  SERIES_LABELS,
} from './evolutionChart';

const MONTHS = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];

// Misma forma que devuelve el backend: 12 ingresos y luego 12 gastos
const fullYear = (income: number[], expense: number[]): Evolution[] => [
  ...MONTHS.map((month, i) => ({ month, type: 'income', value: income[i] ?? 0 })),
  ...MONTHS.map((month, i) => ({ month, type: 'expense', value: expense[i] ?? 0 })),
];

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
  it('genera barras de ingresos y gastos con etiquetas legibles y el número de mes', () => {
    const { columns } = buildEvolutionData(fullYear([1000], [400]), 2025, MAR_2026);

    expect(columns).toHaveLength(24);
    expect(columns.slice(0, 2)).toEqual([
      { month: 'Ene', monthNumber: 1, series: SERIES_LABELS.income, value: 1000 },
      { month: 'Ene', monthNumber: 1, series: SERIES_LABELS.expense, value: 400 },
    ]);
    expect(columns[columns.length - 1]).toMatchObject({ month: 'Dic', monthNumber: 12 });
  });

  it('calcula el saldo neto (ingresos − gastos) de cada mes, también negativo', () => {
    const { balance } = buildEvolutionData(fullYear([1000, 200], [400, 500]), 2025, MAR_2026);

    expect(balance.slice(0, 3)).toEqual([
      { month: 'Ene', monthNumber: 1, value: 600 },
      { month: 'Feb', monthNumber: 2, value: -300 },
      { month: 'Mar', monthNumber: 3, value: 0 },
    ]);
  });

  it('no dibuja los meses futuros del año en curso', () => {
    const { columns, balance } = buildEvolutionData(fullYear([1], [1]), 2026, MAR_2026);

    expect(balance.map((b) => b.month)).toEqual(['Ene', 'Feb', 'Mar']);
    expect(columns).toHaveLength(6);
  });

  it('devuelve datos vacíos para un año futuro o sin evolución', () => {
    expect(buildEvolutionData(fullYear([1], [1]), 2027, MAR_2026)).toEqual({
      columns: [],
      balance: [],
    });
    expect(buildEvolutionData([], 2025, MAR_2026)).toEqual({ columns: [], balance: [] });
  });

  it('no redondea los importes (el formato se aplica al mostrarlos)', () => {
    const { columns } = buildEvolutionData(fullYear([], [20.456]), 2025, MAR_2026);

    expect(columns[1].value).toBe(20.456);
  });

  it('no depende del orden de las entradas ni de los nombres de los meses', () => {
    const evolution: Evolution[] = [
      { month: 'Jan', type: 'expense', value: 30 },
      { month: 'Jan', type: 'income', value: 100 },
      { month: 'Feb', type: 'income', value: 50 },
    ];

    expect(buildEvolutionData(evolution, 2025, MAR_2026).balance).toEqual([
      { month: 'Jan', monthNumber: 1, value: 70 },
      { month: 'Feb', monthNumber: 2, value: 50 },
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

describe('amountDomain', () => {
  it('cubre barras y línea e incluye siempre el 0', () => {
    expect(amountDomain([{ value: 100 }, { value: 400 }], [{ value: -300 }])).toEqual([-300, 400]);
    expect(amountDomain([{ value: 50 }], [{ value: 20 }])).toEqual([0, 50]);
    expect(amountDomain([], [])).toEqual([0, 0]);
  });
});
