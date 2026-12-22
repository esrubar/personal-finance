import { Types } from 'mongoose';
import { ExpenseModel } from '../expense/expenseModel';
import { IncomeModel } from '../income/incomeModel';
import { roundToCents } from '../savingProject/projectBalance';
import { TagDocument } from './tag';
import { getTagById } from './tagService';
import { CurrentUser } from '../user/user';

interface NamedRef {
  _id: Types.ObjectId;
  name: string;
}

export interface TagMovement {
  _id: Types.ObjectId;
  type: 'expense' | 'income';
  /** En los gastos, el importe real: ya descontados los ingresos vinculados. */
  amount: number;
  description?: string;
  transactionDate?: Date;
  /** `null` si la categoría ya no existe. */
  category: NamedRef | null;
  /** Proyecto de ahorro con el que se pagó el gasto. */
  savingProject: NamedRef | null;
  /** Ingreso ya descontado de un gasto de este tag: no se suma otra vez en los totales. */
  isDiscounted: boolean;
}

export interface TagSummary {
  tag: TagDocument;
  totals: {
    expenses: number;
    incomes: number;
    /** Parte de `expenses` pagada con proyectos de ahorro. */
    fromProjects: number;
  };
  /** De mayor a menor gasto. */
  byCategory: { category: NamedRef | null; expenses: number; incomes: number }[];
  /** De más reciente a más antiguo. */
  movements: TagMovement[];
}

const sumAmounts = (movements: TagMovement[]): number =>
  roundToCents(movements.reduce((total, { amount }) => total + amount, 0));

const ofType = (movements: TagMovement[], type: TagMovement['type']) =>
  movements.filter((movement) => movement.type === type);

const groupByCategory = (movements: TagMovement[]): TagSummary['byCategory'] => {
  const groups = new Map<string, TagMovement[]>();
  for (const movement of movements) {
    const key = movement.category?._id.toString() ?? '';
    groups.set(key, [...(groups.get(key) ?? []), movement]);
  }
  return [...groups.values()]
    .map((group) => ({
      category: group[0].category,
      expenses: sumAmounts(ofType(group, 'expense')),
      incomes: sumAmounts(ofType(group, 'income')),
    }))
    .sort((a, b) => b.expenses - a.expenses || b.incomes - a.incomes);
};

/** Totales, desglose por categoría y movimientos de un tag propio, de todas las fechas. */
export const getTagSummary = async (id: string, user: CurrentUser): Promise<TagSummary> => {
  const tag = await getTagById(id, user);
  const filter = { userId: user._id, tagIds: tag._id };

  const [expenses, incomes] = await Promise.all([
    ExpenseModel.find(filter)
      .populate<{ category: NamedRef | null }>('category', 'name')
      .populate<{ projectId: NamedRef | null }>('projectId', 'name')
      .lean(),
    IncomeModel.find(filter).populate<{ category: NamedRef | null }>('category', 'name').lean(),
  ]);
  const expenseIds = new Set(expenses.map((expense) => expense._id.toString()));

  const movements: TagMovement[] = [
    ...expenses.map((expense): TagMovement => ({
      _id: expense._id,
      type: 'expense',
      amount: expense.realAmount,
      description: expense.description,
      transactionDate: expense.transactionDate,
      category: expense.category,
      savingProject: expense.projectId ?? null,
      isDiscounted: false,
    })),
    ...incomes.map((income): TagMovement => ({
      _id: income._id,
      type: 'income',
      amount: income.amount,
      description: income.description,
      transactionDate: income.transactionDate,
      category: income.category,
      savingProject: null,
      isDiscounted: expenseIds.has(income.linkedExpenseId?.toString() ?? ''),
    })),
  ].sort((a, b) => (b.transactionDate?.getTime() ?? 0) - (a.transactionDate?.getTime() ?? 0));

  const counted = movements.filter((movement) => !movement.isDiscounted);
  const countedExpenses = ofType(counted, 'expense');

  return {
    tag,
    totals: {
      expenses: sumAmounts(countedExpenses),
      incomes: sumAmounts(ofType(counted, 'income')),
      fromProjects: sumAmounts(countedExpenses.filter((expense) => expense.savingProject)),
    },
    byCategory: groupByCategory(counted),
    movements,
  };
};
