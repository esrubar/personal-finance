// Domain Interface
import { HydratedDocument, Types } from 'mongoose';

export interface Category {
  name: string;
  type?: string;
  isCalculable?: boolean;
  isEnabled: boolean;
  /** Dueño del documento. */
  userId: Types.ObjectId;
  auditable: {
    createdAt: Date;
    updatedAt: Date;
    createdBy: string;
    updatedBy: string;
  };
}

export type CategoryDocument = HydratedDocument<Category>;
