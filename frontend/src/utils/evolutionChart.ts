import type { Evolution } from '../models/overview';
import { formatAmount } from './numberUtils';

// Nombres legibles de cada serie del gráfico (leyenda y tooltip)
export const SERIES_LABELS = {
  income: 'Ingresos',
  expense: 'Gastos',
  balance: 'Saldo neto',
} as const;

export interface EvolutionColumn {
  month: string;
  monthNumber: number;
  series: string;
  value: number;
}

export interface EvolutionBalance {
  month: string;
  monthNumber: number;
  value: number;
}

export interface EvolutionChartData {
  columns: EvolutionColumn[];
  balance: EvolutionBalance[];
}

// Importe en euros para el tooltip y el eje Y
export const formatEuro = (value?: number | null): string => `${formatAmount(value)}€`;

// Último mes (1-12) que se dibuja: los meses futuros del año en curso no tienen datos todavía.
// 0 si el año es futuro
export const lastVisibleMonth = (year: number, today: Date): number => {
  if (year < today.getFullYear()) return 12;
  if (year > today.getFullYear()) return 0;
  return today.getMonth() + 1;
};

// Prepara los datos del gráfico de evolución: barras de ingresos y gastos y línea de saldo neto
// por mes. El número de mes sale del orden en que aparece cada etiqueta (el backend envía los
// meses de enero a diciembre), así no depende de los nombres que use la API
export const buildEvolutionData = (
  evolution: Evolution[],
  year: number,
  today: Date = new Date()
): EvolutionChartData => {
  const lastMonth = lastVisibleMonth(year, today);
  const months: { month: string; income: number; expense: number }[] = [];

  for (const { month, type, value } of evolution) {
    let entry = months.find((m) => m.month === month);
    if (!entry) {
      entry = { month, income: 0, expense: 0 };
      months.push(entry);
    }
    if (type === 'income' || type === 'expense') entry[type] += value;
  }

  const visible = months
    .map((m, index) => ({ ...m, monthNumber: index + 1 }))
    .filter((m) => m.monthNumber <= lastMonth);

  return {
    columns: visible.flatMap(({ month, monthNumber, income, expense }) => [
      { month, monthNumber, series: SERIES_LABELS.income, value: income },
      { month, monthNumber, series: SERIES_LABELS.expense, value: expense },
    ]),
    balance: visible.map(({ month, monthNumber, income, expense }) => ({
      month,
      monthNumber,
      value: income - expense,
    })),
  };
};

// Dominio [mínimo, máximo] del eje Y que cubre barras y línea; incluye siempre el 0 para que las
// barras empiecen en el eje y un saldo negativo quede por debajo
export const amountDomain = (
  columns: { value: number }[],
  balance: { value: number }[]
): [number, number] => {
  const values = [0, ...columns.map((c) => c.value), ...balance.map((b) => b.value)];
  return [Math.min(...values), Math.max(...values)];
};
