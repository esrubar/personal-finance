import dayjs from 'dayjs';
import type { Auditable } from './auditable';
import type { BankTransaction } from './bankTransaction';
import type { MinimalCategory } from './category';

export interface Income {
  _id?: string;
  amount: number;
  category: MinimalCategory;
  transactionDate?: Date;
  description?: string;
  auditable?: Auditable;
  /** Gasto vinculado; al editar, `null` quita el vínculo. */
  linkedExpenseId?: string | null;
}

/** Totales de `GET /api/incomes`. */
export interface IncomeListSummary {
  /** Total ingresado en el periodo, sin filtros de categoría/texto/vinculación. */
  periodTotal: number;
  /** Total de los ingresos que cumplen los filtros. */
  filteredTotal: number;
}

export interface MinimalIncome {
  _id: string;
  amount: number;
  description?: string;
  linkedExpenseId?: string | null;
}

export const createIncomeFromTransaction = (
  transaction: Omit<BankTransaction, '_id' | 'auditable' | 'category'>,
  categoryId: string
): Income => {
  const category = { _id: categoryId, name: '' };
  return {
    amount: transaction.amount,
    category: category,
    transactionDate: transaction.date ? dayjs(transaction.date, 'DD/MM/YYYY').toDate() : undefined,
    description: transaction.description,
    linkedExpenseId: transaction.linkedExpenseId,
  };
};
