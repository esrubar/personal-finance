import type { MinimalCategory } from './category.ts';

export interface SavingEntry {
  _id?: string;
  projectId: string;
  amount: number;
  date: Date;
  note?: string;
}

export interface SavingEntryDto {
  _id?: string;
  projectId: string;
  amount: number;
  date: Date;
  note?: string;
  // Solo en las líneas de gasto
  category?: MinimalCategory | null;
}
