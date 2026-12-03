import mongoose, { Types } from 'mongoose';
import { MinimalSavingProject } from '../savingProject/savingProject';

export interface SavingEntry {
  projectId: mongoose.Types.ObjectId;
  amount: number;
  note?: string;
  date: Date;
  auditable: {
    createdAt: Date;
    updatedAt: Date;
    createdBy: string;
    updatedBy: string;
  };
}

export interface SavingEntryWithMinimalProject {
  id: Types.ObjectId | string;
  amount: number;
  date: Date;
  note?: string;
  savingProject: MinimalSavingProject;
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
