import type { Auditable } from './auditable';
import type { BankTransaction } from './bankTransaction';
import type { MinimalCategory } from './category';
import type { MinimalIncome } from './income.ts';
import type { MinimalSavingProject } from './savingProject.ts';
import type { MinimalTag } from './tag.ts';
import { bankDateToApiDay } from '../utils/calendarDay.ts';

export interface Expense {
  _id?: string;
  amount: number;
  realAmount?: number;
  category: MinimalCategory;
  savingProject?: MinimalSavingProject;
  /**
   * Proyecto de ahorro al crear o editar el gasto; `null` lo quita. Las respuestas lo traen en
   * `savingProject`.
   */
  projectId?: string | null;
  /**
   * Día de calendario: se envía como `AAAA-MM-DD` y la API lo devuelve a las 00:00 UTC
   * (`2026-05-01T00:00:00.000Z`). Se lee con `fromApiDay`/`formatApiDay`.
   */
  transactionDate?: string;
  description?: string;
  /** Tags en los listados; para cambiarlos se envía `tagIds`. */
  tags?: MinimalTag[];
  /** Tags al crear o editar: `[]` los quita todos y, si no se envía, no cambian. */
  tagIds?: string[];
  userId?: string;
  auditable?: Auditable;
  tempId?: string;
  incomes?: MinimalIncome[];
}

/** Totales de `GET /api/expenses`. */
export interface ExpenseListSummary {
  /** Gasto real del periodo, sin filtros de categoría/texto/proyecto y sin gastos de proyecto. */
  periodTotal: number;
  /** Gasto real que cumple los filtros, sin gastos de proyecto. */
  filteredTotal: number;
  /** Gasto real de los gastos de proyecto que cumplen los filtros. */
  projectTotal: number;
}

export interface ExpensesSummary {
  expenses: Expense[];
  totalAmount: number;
}

export const createExpenseFromTransaction = (
  transaction: Omit<BankTransaction, '_id' | 'auditable' | 'category'>,
  categoryId: string,
  projectId?: string
): Expense => {
  const category = { _id: categoryId, name: '' };
  const savingProject = projectId ? { _id: projectId, name: '', amount: 0 } : undefined;
  return {
    amount: transaction.amount,
    category: category,
    savingProject: savingProject,
    transactionDate: transaction.date ? bankDateToApiDay(transaction.date) : undefined,
    description: transaction.description,
    tagIds: transaction.tagIds,
    tempId: transaction.tempId,
  };
};
