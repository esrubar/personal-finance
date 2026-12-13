export type ExpenseProjectFilter = 'all' | 'only' | 'exclude';

/** Parámetros de `GET /api/expenses`. */
export interface FilteredExpenseParams {
  page: number;
  limit: number;
  /** `AAAA-MM-DD`; sin `from` el backend usa el mes actual. */
  from?: string;
  /** `AAAA-MM-DD`, incluido; sin `to` el backend usa el final del mes de `from`. */
  to?: string;
  category?: string[];
  /** Ids de tags: movimientos que tengan alguno de ellos. */
  tag?: string[];
  q?: string;
  project?: ExpenseProjectFilter;
}
