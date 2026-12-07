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

/** Cuerpo de `PUT /api/monthlyPlan/:month/:year`: el plan completo del mes. */
export interface SaveMonthPlanDto {
  budgets: { categoryId: string; amount: number }[];
  savings: { projectId: string; amount: number }[];
}
