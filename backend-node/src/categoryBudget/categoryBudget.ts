import { Types } from 'mongoose';

// Domain Interface
export interface CategoryBudget {
  categoryId: Types.ObjectId | string;
  month: number;
  year: number;
  budgetAmount: number;
  /** Dueño del documento. */
  userId: Types.ObjectId;
  auditable: {
    createdAt: Date;
    updatedAt: Date;
    createdBy: string;
    updatedBy: string;
  };
}
