import type { Auditable } from './auditable';
import type { SavingEntryDto } from './savingEntries.ts';

/**
 * - `saving`: ahorro (dinero que podrías no gastar: un viaje, amueblar la casa...).
 * - `provision`: fondo para gastos que ya tienes pero se pagan de forma irregular (luz, agua...).
 */
export type SavingProjectKind = 'saving' | 'provision';

export interface MinimalSavingProject {
  _id: string;
  amount: number;
  name: string;
  goal?: number;
}

export interface SavingProject extends MinimalSavingProject {
  status: 'active' | 'completed' | 'paused';
  // Los proyectos creados antes de este campo no lo tienen: cuentan como `saving`
  kind?: SavingProjectKind;
  userId?: string;
  auditable: Auditable;
}

export interface SavingProjectWithEntries extends MinimalSavingProject {
  kind?: SavingProjectKind;
  savingEntries: SavingEntryDto[];
}
