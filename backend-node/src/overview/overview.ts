export interface Stats {
  income: number;
  // Gastos pagados con el sueldo: no incluye los pagados desde proyectos de ahorro ni fondos
  expenses: number;
  // Aportaciones del mes a proyectos de ahorro (`saving`)
  savings: number;
  // Aportaciones del mes a fondos para gastos (`provision`): gasto apartado, no ahorro
  provisions: number;
  // Gastos del mes pagados desde proyectos de ahorro (`saving`)
  spentFromSavings: number;
  budget: number;
}

/** Cifras de un mes que se comparan con las del mes anterior en las tarjetas del resumen. */
export type MonthTotals = Pick<Stats, 'income' | 'expenses' | 'savings' | 'provisions'>;

/** Gasto del mes pagado desde un proyecto de ahorro, agrupado por proyecto y categoría. */
export interface SpentFromSavingsLine {
  projectName: string;
  categoryName: string;
  amount: number;
}

/** Aportaciones del mes separadas por tipo de proyecto. */
export interface MonthlyContributions {
  savings: number;
  provisions: number;
}

/**
 * Serie del gráfico de evolución: ingresos, gastos, lo apartado en fondos para gastos y lo
 * aportado a proyectos de ahorro.
 */
export type EvolutionType = 'income' | 'expense' | 'provision' | 'saving';

export interface Evolution {
  month: string;
  type: EvolutionType;
  value: number;
}

export interface OverviewData {
  stats: Stats;
  // Cifras del mes anterior, para comparar con las del mes seleccionado
  previousStats: MonthTotals;
  evolution: Evolution[];
  monthlyComparison: MonthlyComparisonResponse;
  spentFromSavingsDetail: SpentFromSavingsLine[];
}

export interface MensualExpenseCompare {
  categoryName: string;
  budgetAmount: number;
  spentAmount: number;
}

export interface MonthlyComparisonResponse {
  comparison: MensualExpenseCompare[];
  spentByNames: { categoryName: string; spentAmount: number }[];
}

export interface OverviewParams {
  month: number;
  year: number;
  userName: string;
}

export interface AggregatedData {
  categoryId: string;
  categoryName?: string;
  amount: number;
}
