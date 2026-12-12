/**
 * Línea de un plan mensual: un presupuesto (`categoryId`) o una aportación a un proyecto de
 * ahorro (`projectId`).
 */
export interface MonthPlanLineDto {
  _id?: string;
  categoryId?: string;
  projectId?: string;
  amount?: number;
}

/** Lo previsto y lo gastado en una categoría en los meses de `PlanHistoryDto.months`. */
export interface CategoryHistoryDto {
  categoryId: string;
  /** Media de lo gastado; un mes sin gasto cuenta como 0. */
  average: number;
  /** En el mismo orden que `PlanHistoryDto.months`. `planned` es `null` si no había presupuesto. */
  months: { planned: number | null; spent: number }[];
}

/** Histórico para ajustar la previsión de un plan, del mes más antiguo al más reciente. */
export interface PlanHistoryDto {
  months: { month: number; year: number }[];
  categories: CategoryHistoryDto[];
}
