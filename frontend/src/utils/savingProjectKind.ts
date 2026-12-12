import type { SavingProjectKind } from '../models/savingProject';

/** Un proyecto es un fondo para gastos solo si lo dice su tipo; sin tipo, es ahorro. */
export const isProvision = (project: { kind?: SavingProjectKind }) => project.kind === 'provision';

export const savingProjectKindLabels: Record<SavingProjectKind, string> = {
  saving: 'Ahorro',
  provision: 'Fondo para gastos',
};
