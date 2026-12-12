import type { MinimalCategory } from './category.ts';

export interface SavingEntry {
  _id?: string;
  projectId: string;
  amount: number;
  /** Día de calendario (`AAAA-MM-DD` al enviarlo, 00:00 UTC en las respuestas). */
  date: string;
  note?: string;
}

export interface SavingEntryDto {
  _id?: string;
  projectId: string;
  amount: number;
  /** Día de calendario a las 00:00 UTC. */
  date: string;
  note?: string;
  // Solo en las líneas de gasto
  category?: MinimalCategory | null;
}
