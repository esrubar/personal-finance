import type { MonthStats } from '../models/overview';
import { monthlyPlanRemainder } from './monthlyPlanRemainder';

const stats = (data: Partial<MonthStats> = {}): MonthStats => ({
  income: 2000,
  expenses: 0,
  savings: 0,
  provisions: 0,
  expensesByCategory: [],
  ...data,
});
const NO_PLAN = { budgets: [], savings: [] };
const food = (amount: number) => ({ categoryId: 'food', amount });
const japan = (amount: number) => ({ projectId: 'japan', amount });

describe('monthlyPlanRemainder', () => {
  it('sin plan es lo que queda de los ingresos', () => {
    const month = stats({ expenses: 300, savings: 100, provisions: 50 });

    expect(monthlyPlanRemainder(month, [], NO_PLAN)).toBe(1550);
  });

  it('resta las líneas de gasto y de ahorro, y puede ser negativo', () => {
    expect(monthlyPlanRemainder(stats(), [], { budgets: [food(250)], savings: [japan(130)] })).toBe(
      1620
    );
    expect(monthlyPlanRemainder(stats(), [], { budgets: [food(2080)], savings: [] })).toBe(-80);
  });

  it('lo ya gastado en una categoría no se descuenta además de su línea', () => {
    const month = stats({
      expenses: 260,
      expensesByCategory: [food(200), { categoryId: 'fun', amount: 60 }],
    });

    // 2000 - 250 de comida - 60 de una categoría sin línea
    expect(monthlyPlanRemainder(month, [], { budgets: [food(250)], savings: [] })).toBe(1690);
  });

  it('si se ha gastado más de lo planeado cuenta lo gastado', () => {
    const month = stats({ expenses: 300, expensesByCategory: [food(300)] });

    expect(monthlyPlanRemainder(month, [], { budgets: [food(250)], savings: [] })).toBe(1700);
  });

  it('suma las líneas repetidas de una categoría antes de comparar con lo gastado', () => {
    const month = stats({ expenses: 100, expensesByCategory: [food(100)] });

    expect(monthlyPlanRemainder(month, [], { budgets: [food(80), food(70)], savings: [] })).toBe(
      1850
    );
  });

  it('guardar el plan no cambia el resultado', () => {
    const plan = { budgets: [food(250)], savings: [japan(130)] };
    const before = monthlyPlanRemainder(stats({ savings: 40 }), [], plan);
    const after = monthlyPlanRemainder(stats({ savings: 170 }), [food(250), japan(130)], plan);

    expect(before).toBe(1580);
    expect(after).toBe(before);
  });

  it('al quitar una aportación guardada, su importe vuelve a estar libre', () => {
    expect(monthlyPlanRemainder(stats({ provisions: 130 }), [japan(130)], NO_PLAN)).toBe(2000);
  });

  it('redondea a céntimos: repartirlo todo da 0', () => {
    const plan = { budgets: [food(0.1), { categoryId: 'fun', amount: 0.2 }], savings: [] };

    expect(monthlyPlanRemainder(stats({ income: 0.3 }), [], plan) + 0).toBe(0);
  });
});
