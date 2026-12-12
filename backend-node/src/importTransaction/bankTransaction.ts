export interface BankTransaction {
  tempId: string;
  date: string | null;
  description: string;
  amount: number | null;
  currency: string | null;
  type: 'income' | 'expense' | null;
  raw: string[];
}

/**
 * Seguridad de que una fila ya está guardada: `probable` (descripción parecida y fecha cercana) o
 * `possible` (solo coinciden la fecha y el importe).
 */
export type DuplicateLevel = 'probable' | 'possible';

export interface DuplicateMatch {
  level: DuplicateLevel;
  /** El gasto o ingreso ya guardado (según el `type` de la fila). */
  movement: { _id: string; description?: string; transactionDate?: Date };
}

/** Fila del extracto tal y como la devuelve la API. */
export interface ImportedTransactionDTO extends BankTransaction {
  duplicate: DuplicateMatch | null;
  suggestedCategoryId: string | null;
}
