import type { MensualExpenseCompare } from './mensualExpenseCompare';

export interface Stats {
  income: number;
  // Gastos pagados con el sueldo: no incluye los pagados desde proyectos de ahorro ni fondos
  expenses: number;
  // Aportaciones del mes a proyectos de ahorro
  savings: number;
  // Aportaciones del mes a fondos para gastos: gasto apartado, no ahorro
  provisions: number;
  // Gastos del mes pagados desde proyectos de ahorro
  spentFromSavings: number;
  budget: number;
}

/** Gasto del mes pagado desde un proyecto de ahorro, por proyecto y categoría. */
export interface SpentFromSavingsLine {
  projectName: string;
  categoryName: string;
  amount: number;
}

// Ingresos, gastos, lo apartado en fondos para gastos y lo aportado a proyectos de ahorro
export type EvolutionType = 'income' | 'expense' | 'provision' | 'saving';

export interface Evolution {
  month: string;
  type: EvolutionType;
  value: number;
}

export interface CategoryDistribution {
  name: string;
  value: number;
}

export interface OverviewData {
  stats: Stats;
  evolution: Evolution[];
  monthlyComparison: MonthlyComparisonResponse;
  spentFromSavingsDetail: SpentFromSavingsLine[];
}

export interface MonthlyComparisonResponse {
  comparison: MensualExpenseCompare[];
  spentByNames: { categoryName: string; spentAmount: number }[];
}
