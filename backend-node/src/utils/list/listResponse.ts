import { ListRange } from './listQuery';

export interface ListMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

/** Respuesta común de los endpoints de listado con filtros. */
export interface ListResponse<T, S extends Record<string, number> = Record<string, number>> {
  data: T[];
  meta: ListMeta;
  /** Totales propios de cada recurso. */
  summary: S;
  /** Rango de fechas aplicado (`to` incluido), si el recurso filtra por fechas. */
  range?: ListRange['label'];
}

export const buildListMeta = (page: number, limit: number, total: number): ListMeta => ({
  page,
  limit,
  total,
  totalPages: Math.ceil(total / limit),
});
