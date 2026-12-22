import { CurrentUser } from '../user/user';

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

/** Lo gastado en el mes en una categoría, con los mismos criterios que `Stats.expenses`. */
export interface CategoryExpense {
  categoryId: string;
  amount: number;
}

/** Totales del mes con sus gastos desglosados por categoría: lo que necesita el plan mensual. */
export interface MonthStats extends MonthTotals {
  expensesByCategory: CategoryExpense[];
}

/** Saldo total de los proyectos de ahorro (sin fondos para gastos) al final de un mes. */
export interface SavingsBalancePoint {
  // Nombre corto del mes ("Ene") y su número (1-12)
  month: string;
  monthNumber: number;
  year: number;
  balance: number;
}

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
  // Saldo ahorrado al final de cada uno de los últimos 12 meses (hasta el seleccionado)
  savingsHistory: SavingsBalancePoint[];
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
  user: CurrentUser;
}

export interface AggregatedData {
  categoryId: string;
  categoryName?: string;
  amount: number;
}
