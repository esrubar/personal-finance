import { HydratedDocument, Types } from 'mongoose';
import { MinimalIncome } from '../income/income';

export interface Expense {
  amount: number;
  realAmount: number;
  category: Types.ObjectId | string;
  projectId?: Types.ObjectId | string | null;
  transactionDate?: Date;
  description?: string;
  /** Los movimientos anteriores a los tags no lo tienen. */
  tagIds?: (Types.ObjectId | string)[];
  tempId?: string;
  /** Dueño del documento. */
  userId: Types.ObjectId;
  auditable: {
    createdAt: Date;
    updatedAt: Date;
    createdBy: string;
    updatedBy: string;
  };
}

export interface ExpenseWithIncomes extends Expense {
  incomes?: MinimalIncome[] | null;
}

export type ExpenseDocument = HydratedDocument<Expense>;
