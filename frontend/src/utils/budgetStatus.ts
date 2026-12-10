// Porcentaje del presupuesto a partir del cual se avisa de que se está acercando al límite
export const BUDGET_WARNING_RATIO = 0.8;

export type BudgetStatus = 'within' | 'warning' | 'over' | 'noBudget';

/**
 * Estado del gasto frente al presupuesto: `over` si lo supera, `warning` desde el 80 % (incluido
 * el 100 % justo), `within` por debajo y `noBudget` si no hay presupuesto (0, negativo o ausente).
 */
export const budgetStatus = (spent: number, budget?: number | null): BudgetStatus => {
  if (budget == null || budget <= 0) return 'noBudget';
  if (spent > budget) return 'over';
  if (spent >= budget * BUDGET_WARNING_RATIO) return 'warning';
  return 'within';
};
