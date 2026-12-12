import type { SavingProject } from '../models/savingProject';

/** Nombre que ve el usuario de cada estado de un proyecto de ahorro. */
export const savingProjectStatusLabels: Record<SavingProject['status'], string> = {
  active: 'Activo',
  paused: 'Pausado',
  completed: 'Completado',
};
