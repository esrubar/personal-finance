import type { Auditable } from './auditable';
import type { MinimalCategory } from './category';

/** Colores que admite un tag: los predefinidos de las etiquetas de Ant Design. */
export type TagColor =
  | 'magenta'
  | 'red'
  | 'volcano'
  | 'orange'
  | 'gold'
  | 'lime'
  | 'green'
  | 'cyan'
  | 'blue'
  | 'geekblue'
  | 'purple';

/** Tag tal como llega dentro de un gasto o ingreso. */
export interface MinimalTag {
  _id: string;
  name: string;
  color: TagColor;
}

/** Agrupa gastos e ingresos por contexto (un viaje, una boda...), aparte de su categoría. */
export interface Tag extends MinimalTag {
  isEnabled: boolean;
  userId?: string;
  auditable?: Auditable;
}

/** Campos que se envían al crear o editar un tag; sin `color`, el backend usa el azul. */
export type TagInput = Pick<Tag, 'name'> & Partial<Pick<Tag, 'color' | 'isEnabled'>>;

/** Movimiento dentro del resumen de un tag. */
export interface TagMovement {
  _id: string;
  type: 'expense' | 'income';
  /** En los gastos, el importe real: ya descontados los ingresos vinculados. */
  amount: number;
  description?: string;
  transactionDate?: string;
  category: MinimalCategory | null;
  savingProject: { _id: string; name: string } | null;
  /** Ingreso ya descontado de un gasto de este tag: no se suma otra vez en los totales. */
  isDiscounted: boolean;
}

/** Respuesta de `GET /api/tags/:id/summary`: movimientos de todas las fechas. */
export interface TagSummary {
  tag: Tag;
  totals: {
    expenses: number;
    incomes: number;
    /** Parte de `expenses` pagada con proyectos de ahorro. */
    fromProjects: number;
  };
  byCategory: { category: MinimalCategory | null; expenses: number; incomes: number }[];
  movements: TagMovement[];
}

/** Cuerpo de `POST /api/tags/from-category`. */
export interface ConvertCategoryInput {
  categoryId: string;
  /** Categoría a la que pasan los movimientos. */
  targetCategoryId: string;
  name: string;
}

export interface ConvertCategoryResult {
  tag: Tag;
  expenses: number;
  incomes: number;
  /** Presupuestos que conserva la categoría antigua. */
  budgets: number;
}
