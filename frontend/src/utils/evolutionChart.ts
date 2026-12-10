import type { Evolution } from '../models/overview';
import { formatAmount } from './numberUtils';

// Nombres legibles de cada serie del gráfico (leyenda y tooltip)
export const SERIES_LABELS = {
  income: 'Ingresos',
  expense: 'Gastos',
  provision: 'Apartado para facturas',
  saving: 'Ahorro',
  savingsRate: 'Tasa de ahorro',
} as const;

// Grupo de barras de cada serie: los gastos y lo apartado para facturas se apilan en la misma
// barra (gasto total), igual que en la tarjeta "Total Spending"
export type EvolutionGroup = 'income' | 'spending' | 'saving';

export interface EvolutionColumn {
  month: string;
  monthNumber: number;
  group: EvolutionGroup;
  series: string;
  value: number;
}

export interface EvolutionSavingsRate {
  month: string;
  monthNumber: number;
  // Porcentaje (0-100) de los ingresos del mes que se han aportado a proyectos de ahorro
  value: number;
}

export interface EvolutionChartData {
  columns: EvolutionColumn[];
  savingsRate: EvolutionSavingsRate[];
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

// Porcentaje con hasta 1 decimal para el tooltip y el eje Y de la tasa de ahorro
export const formatPercent = (value: number): string => `${Math.round(value * 10) / 10}%`;

type MonthTotals = Record<Evolution['type'], number>;

// Prepara los datos del gráfico de evolución: barras de ingresos, gasto total (gastos + apartado
// para facturas, apilados) y ahorro por mes, y la línea de tasa de ahorro. Los meses sin
// ingresos no tienen tasa. El número de mes sale del orden en que aparece cada etiqueta (el
// backend envía los meses de enero a diciembre), así no depende de los nombres que use la API
export const buildEvolutionData = (
  evolution: Evolution[],
  year: number,
  today: Date = new Date()
): EvolutionChartData => {
  const lastMonth = lastVisibleMonth(year, today);
  const months: ({ month: string } & MonthTotals)[] = [];

  for (const { month, type, value } of evolution) {
    let entry = months.find((m) => m.month === month);
    if (!entry) {
      entry = { month, income: 0, expense: 0, provision: 0, saving: 0 };
      months.push(entry);
    }
    if (type in SERIES_LABELS) entry[type] += value;
  }

  const visible = months
    .map((m, index) => ({ ...m, monthNumber: index + 1 }))
    .filter((m) => m.monthNumber <= lastMonth);

  return {
    columns: visible.flatMap(
      ({ month, monthNumber, income, expense, provision, saving }): EvolutionColumn[] => [
        { month, monthNumber, group: 'income', series: SERIES_LABELS.income, value: income },
        { month, monthNumber, group: 'spending', series: SERIES_LABELS.expense, value: expense },
        {
          month,
          monthNumber,
          group: 'spending',
          series: SERIES_LABELS.provision,
          value: provision,
        },
        { month, monthNumber, group: 'saving', series: SERIES_LABELS.saving, value: saving },
      ]
    ),
    savingsRate: visible
      .filter(({ income }) => income > 0)
      .map(({ month, monthNumber, income, saving }) => ({
        month,
        monthNumber,
        value: (saving / income) * 100,
      })),
  };
};
