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
