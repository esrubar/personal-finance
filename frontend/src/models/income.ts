import type { Auditable } from './auditable';
import type { BankTransaction } from './bankTransaction';
import type { MinimalCategory } from './category';
import type { MinimalTag } from './tag.ts';
import { bankDateToApiDay } from '../utils/calendarDay.ts';

export interface Income {
  _id?: string;
  amount: number;
  category: MinimalCategory;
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
    transactionDate: transaction.date ? bankDateToApiDay(transaction.date) : undefined,
    description: transaction.description,
    tagIds: transaction.tagIds,
    linkedExpenseId: transaction.linkedExpenseId,
  };
};
