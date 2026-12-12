import type { MonthPlanLine, SaveMonthPlan } from '../models/monthlyPlan';
import type { MonthStats } from '../models/overview';
import { roundTo2 } from './numberUtils';

const sumAmounts = (lines: { amount?: number }[]) =>
  lines.reduce((sum, line) => sum + (line.amount ?? 0), 0);

/**
 * Dinero del mes que queda libre con el plan que se está editando. Cada euro se descuenta una vez:
 *
 * - De cada categoría se resta lo planeado o lo ya gastado, lo que sea mayor. Los gastos de
 *   categorías sin línea también se restan.
 * - Las aportaciones del plan guardado ya están en las cifras del mes, y al guardar se sustituyen
 *   por las del formulario: solo se restan estas y las hechas fuera del plan.
 *
 * @param savedPlan líneas del plan guardado del mes (vacío si no tiene)
 * @param plan plan del formulario, aún sin guardar
 */
export const monthlyPlanRemainder = (
  { income, expenses, savings, provisions, expensesByCategory }: MonthStats,
  savedPlan: MonthPlanLine[],
  plan: SaveMonthPlan
): number => {
  const spent = new Map(expensesByCategory.map((e) => [e.categoryId, e.amount]));
  // Se agrupa por si hay dos líneas de la misma categoría mientras se edita
  const planned = new Map<string, number>();
  for (const { categoryId, amount } of plan.budgets) {
    planned.set(categoryId, (planned.get(categoryId) ?? 0) + amount);
  }
  const pendingExpenses = [...planned].reduce(
    (sum, [categoryId, amount]) => sum + Math.max(0, amount - (spent.get(categoryId) ?? 0)),
    0
  );

  const savedContributions = sumAmounts(savedPlan.filter((line) => line.projectId));
  const otherContributions = savings + provisions - savedContributions;

  return roundTo2(
    income - expenses - pendingExpenses - otherContributions - sumAmounts(plan.savings)
  );
};
