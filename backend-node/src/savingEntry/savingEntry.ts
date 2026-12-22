import mongoose, { Types } from 'mongoose';

export interface SavingEntry {
  projectId: mongoose.Types.ObjectId;
  amount: number;
  note?: string;
  date: Date;
  /** Dueño del documento. */
  userId: Types.ObjectId;
  auditable: {
    createdAt: Date;
    updatedAt: Date;
    createdBy: string;
    updatedBy: string;
  };
}

export interface SavingEntryDto {
  _id?: Types.ObjectId | string;
  projectId: mongoose.Types.ObjectId;
  amount: number;
  note?: string;
  date: Date;
  // Solo en las líneas de gasto: categoría del gasto asociado al proyecto
  category?: { _id: Types.ObjectId | string; name: string } | null;
}
