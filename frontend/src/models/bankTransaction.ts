/**
 * Seguridad de que una fila ya está guardada: `probable` (descripción parecida y fecha cercana) o
 * `possible` (solo coinciden la fecha y el importe).
 */
export type DuplicateLevel = 'probable' | 'possible';

export interface DuplicateMatch {
  level: DuplicateLevel;
  /** El gasto o ingreso ya guardado (según el `type` de la fila). */
  movement: { _id: string; description?: string; transactionDate?: string };
}

export interface BankTransaction {
  tempId: string;
  /** Fecha en formato `DD/MM/YYYY`, como la devuelve el backend. */
  date: string | null;
  description: string;
  amount: number;
  currency: string | null;
  type: 'income' | 'expense';
  raw: string[];
  categoryId: string;
  projectId?: string;
  tagIds?: string[];
  linkedExpenseId?: string;
  /** Movimiento guardado que parece el mismo que esta fila. */
  duplicate?: DuplicateMatch | null;
  /** Categoría de un movimiento guardado parecido. */
  suggestedCategoryId?: string | null;
  /** Fila desmarcada en la tabla: no se guarda. Solo existe en el navegador. */
  skipped?: boolean;
}
