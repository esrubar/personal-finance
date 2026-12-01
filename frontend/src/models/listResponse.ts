export interface ListMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

/** Respuesta común de los endpoints de listado con filtros. */
export interface ListResponse<T, S = Record<string, number>> {
  data: T[];
  meta: ListMeta;
  /** Totales propios de cada recurso. */
  summary: S;
  /** Rango de fechas aplicado (`AAAA-MM-DD`, `to` incluido), si el recurso filtra por fechas. */
  range?: { from: string; to: string };
}
