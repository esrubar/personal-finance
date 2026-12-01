import { CategoryDTO } from '../category/categoryDTO';
import { AuditableDTO } from '../auditable/auditableDTO';
import { Types } from 'mongoose';
import { MinimalCategory } from '../category/category';
import { MinimalSavingProject } from '../savingProject/savingProject';
import { MinimalIncome } from '../income/income';

export interface ExpenseDTO {
  id?: string;
  amount: number;
  category: CategoryDTO;
  auditable?: AuditableDTO;
  transactionDate?: Date;
  description?: string;
  tempId?: string;
}

export interface PaginatedExpense {
  _id: Types.ObjectId;
  amount: number;
  /** Importe menos los ingresos vinculados. */
  realAmount: number;
  incomes: MinimalIncome[];
  category: MinimalCategory;
  savingProject?: MinimalSavingProject;
  transactionDate?: string;
  description?: string;
}

export interface MensualExpenseDTO {
  categoryId: string;
  totalAmount: number;
  CategoryName: string;
}

export interface SavingProjectExpense {
  id: Types.ObjectId | string;
  projectId: Types.ObjectId;
  realAmount: number;
  transactionDate: Date;
  description?: string;
}
