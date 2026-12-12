import type { CategoryHistory, ProjectHistory, SaveMonthPlan } from '../models/monthlyPlan';
import { roundTo2 } from './numberUtils';

// Desviación sobre lo previsto a partir de la cual se avisa
const WARNING_RATIO = 0.1;
const OVER_RATIO = 0.25;
const BELOW_RATIO = 0.25;

/**
 * - `over` / `warning`: el último mes se gastó más de un 25 % / 10 % por encima de lo previsto.
 * - `below`: los 3 meses se gastó más de un 25 % por debajo: hay margen para bajar la previsión.
 * - `within`: en lo previsto, o sin presupuesto con el que comparar.
 */
export type PlanDeviation = 'over' | 'warning' | 'below' | 'within';

export const planDeviation = ({ months }: CategoryHistory): PlanDeviation => {
  const last = months[months.length - 1];
  if (!last) return 'within';

  if (last.planned !== null) {
    if (last.spent > roundTo2(last.planned * (1 + OVER_RATIO))) return 'over';
    if (last.spent > roundTo2(last.planned * (1 + WARNING_RATIO))) return 'warning';
  }
  const isBelow = months.every(
    ({ planned, spent }) => planned !== null && spent < roundTo2(planned * (1 - BELOW_RATIO))
  );
  return isBelow ? 'below' : 'within';
};

/** La aportación prevista a un fondo no cubre la media de lo que se gasta desde él. */
export const isContributionShort = (amount: number, { average }: ProjectHistory): boolean =>
  amount < average;

/** Importe que se propone para una línea: su media de gasto, redondeada al euro hacia arriba. */
export const suggestedAmount = ({ average }: { average: number }): number =>
  Math.max(0, Math.ceil(average));

/**
 * Lo que se liberaría ajustando a la media las categorías del plan que se quedan siempre por debajo
 * de lo previsto.
 */
export const releasableAmount = (
  budgets: SaveMonthPlan['budgets'],
  history: Map<string, CategoryHistory>
): number =>
  roundTo2(
    budgets.reduce((sum, { categoryId, amount }) => {
      const category = history.get(categoryId);
      if (!category || planDeviation(category) !== 'below') return sum;
      return sum + Math.max(0, amount - suggestedAmount(category));
    }, 0)
  );

/** Categorías con gasto en el histórico que no están en el plan, de mayor a menor media. */
export const unplannedCategories = (
  budgets: SaveMonthPlan['budgets'],
  categories: CategoryHistory[]
): CategoryHistory[] => {
  const planned = new Set(budgets.map((b) => b.categoryId));
  return categories
    .filter((c) => c.average > 0 && !planned.has(c.categoryId))
    .sort((a, b) => b.average - a.average);
};
