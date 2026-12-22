import { Types } from 'mongoose';
import { SavingEntryDto } from '../savingEntry/savingEntry';

/**
 * Tipo de proyecto:
 * - `saving`: ahorro (dinero que podrías no gastar: un viaje, amueblar la casa...).
 * - `provision`: fondo para gastos que ya tienes pero que se pagan de forma irregular (luz,
 *   agua, seguros...). Sus aportaciones no cuentan como ahorro sino como gasto apartado.
 */
export const SAVING_PROJECT_KINDS = ['saving', 'provision'] as const;
export type SavingProjectKind = (typeof SAVING_PROJECT_KINDS)[number];

export interface SavingProject {
  amount: number;
  goal?: number;
  name: string;
  status: 'active' | 'completed' | 'paused';
  // Los proyectos creados antes de este campo no lo tienen en BD: cuentan como `saving`
  kind?: SavingProjectKind;
  /** Dueño del documento. */
  userId: Types.ObjectId;
  auditable: {
    createdAt: Date;
    updatedAt: Date;
    createdBy: string;
    updatedBy: string;
  };
}
export interface MinimalSavingProject {
  _id: Types.ObjectId | string;
  amount: number;
  goal?: number;
  name: string;
}

export interface SavingProjectWithEntries extends MinimalSavingProject {
  kind: SavingProjectKind;
  savingEntries: SavingEntryDto[];
}
