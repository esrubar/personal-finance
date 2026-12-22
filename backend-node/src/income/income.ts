import { HydratedDocument, Types } from 'mongoose';

export interface Income {
  amount: number;
  category: Types.ObjectId | string;
  transactionDate?: Date;
  description?: string;
  /** Los movimientos anteriores a los tags no lo tienen. */
  tagIds?: (Types.ObjectId | string)[];
  linkedExpenseId?: Types.ObjectId | string | null;
  /** Dueño del documento. */
  userId: Types.ObjectId;
  auditable: {
    createdAt: Date;
    updatedAt: Date;
    createdBy: string;
    updatedBy: string;
  };
}

export interface MinimalIncome {
  _id: string;
  amount: number;
  description?: string;
  linkedExpenseId?: Types.ObjectId | string;
}

export interface IncomeGroupedByLinkedExpense {
  _id: Types.ObjectId | string;
  incomes: MinimalIncome[];
}

export type IncomeDocument = HydratedDocument<Income>;
