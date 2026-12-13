import { Types } from 'mongoose';
import { MinimalIncome } from '../income/income';
import { MinimalTag } from '../tag/tagList';

export interface PaginatedExpense {
  _id: Types.ObjectId;
  amount: number;
  /** Importe menos los ingresos vinculados. */
  realAmount: number;
  incomes: MinimalIncome[];
  /** Con `_id`, como el resto de entidades que recibe el frontend. */
  category: { _id: Types.ObjectId | string; name: string };
  savingProject?: { _id: Types.ObjectId | string; name: string; amount: number };
  tags: MinimalTag[];
  transactionDate?: Date;
  description?: string;
}

export interface MensualExpenseDTO {
  categoryId: string;
  totalAmount: number;
  CategoryName: string;
}
