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
  linkedExpenseId?: string;
}
