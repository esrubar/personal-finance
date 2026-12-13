import { Types } from 'mongoose';
import { PaginatedExpense } from './expenseDTO';
import { MinimalTag } from '../tag/tagList';

/** Gasto tal como sale del aggregate del listado (`incomesLookupStages` + `displayLookupStages`). */
export interface ExpenseListRow {
  _id: Types.ObjectId;
  amount: number;
  realAmount?: number;
  incomes?: {
    _id: Types.ObjectId;
    amount: number;
    description?: string;
    linkedExpenseId?: Types.ObjectId;
  }[];
  category: { _id: Types.ObjectId; name: string };
  projectId?: { _id: Types.ObjectId; name: string; amount: number } | null;
  tags: MinimalTag[];
  transactionDate?: Date;
  description?: string;
}

/**
 * Convierte un gasto del aggregate del listado (con `category` y `projectId` ya resueltos,
 * `incomes` vinculados, `tags` y `realAmount`) al DTO que recibe el frontend.
 */
export const mapToPaginatedExpense = (expense: ExpenseListRow): PaginatedExpense => ({
  _id: expense._id,
  amount: expense.amount,
  realAmount: expense.realAmount ?? expense.amount,
  incomes: (expense.incomes ?? []).map((income) => ({
    _id: income._id.toString(),
    amount: income.amount,
    description: income.description,
    linkedExpenseId: income.linkedExpenseId?.toString(),
  })),
  category: {
    _id: expense.category._id,
    name: expense.category.name,
  },
  savingProject: expense.projectId
    ? {
        _id: expense.projectId._id,
        name: expense.projectId.name,
        amount: expense.projectId.amount,
      }
    : undefined,
  tags: expense.tags,
  description: expense.description,
  transactionDate: expense.transactionDate,
});
