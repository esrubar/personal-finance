/**
 * Línea de un plan mensual: un presupuesto (`categoryId`) o una aportación a un proyecto de
 * ahorro (`projectId`).
 */
export interface MonthPlanLine {
  _id?: string;
  categoryId?: string;
  projectId?: string;
  amount?: number;
}

/** Plan completo de un mes que se envía al guardar; reemplaza el que hubiera. */
export interface SaveMonthPlan {
  budgets: { categoryId: string; amount: number }[];
  savings: { projectId: string; amount: number }[];
}

/** Lo previsto y lo gastado en una categoría en los meses de `PlanHistory.months`. */
export interface CategoryHistory {
  categoryId: string;
  /** Media de lo gastado; un mes sin gasto cuenta como 0. */
  average: number;
  /** En el mismo orden que `PlanHistory.months`. `planned` es `null` si no había presupuesto. */
  months: { planned: number | null; spent: number }[];
}

/** Lo gastado desde un fondo para gastos. */
export interface ProjectHistory {
  projectId: string;
  /** Media mensual de lo gastado desde el fondo. */
  average: number;
  /** Meses con los que se calcula la media: 12, o menos si el fondo es más reciente. */
  monthCount: number;
}

/** Histórico de los 3 últimos meses terminados, del más antiguo al más reciente. */
export interface PlanHistory {
  months: { month: number; year: number }[];
  categories: CategoryHistory[];
  /** Solo fondos para gastos con algún gasto en los 12 últimos meses terminados. */
  projects: ProjectHistory[];
}
