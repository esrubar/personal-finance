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
