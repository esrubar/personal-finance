import { ListQuery } from './listQuery';
import { CurrentUser } from '../../user/user';

export interface ListMatchOptions {
  /** Usuario propietario de los documentos. */
  user: CurrentUser;
  /** Campo de fecha sobre el que se aplica el rango. */
  dateField?: string;
  /** Campo con la referencia a la categoría. */
  categoryField?: string;
  /** Campos en los que se busca el texto `q` (coincidencia parcial, sin mayúsculas). */
  searchFields?: string[];
  /** Condiciones propias del recurso (p. ej. filtro de proyecto); se combinan con `$and`. */
  extraConditions?: Record<string, unknown>[];
}

/** Escapa los caracteres especiales para usar un texto del usuario dentro de una regex. */
export const escapeRegex = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * Construye el `$match` común de un listado: usuario, rango de fechas, categorías y búsqueda.
 * Las condiciones que usan `$or` (búsqueda en varios campos, `extraConditions`) van dentro de
 * `$and` para que no se pisen entre sí.
 */
export const buildListMatch = (
  query: Pick<ListQuery, 'range' | 'categories' | 'q'>,
  {
    user,
    dateField = 'transactionDate',
    categoryField = 'category',
    searchFields = ['description'],
    extraConditions = [],
  }: ListMatchOptions,
): Record<string, unknown> => {
  const match: Record<string, unknown> = {
    userId: user._id,
    [dateField]: { $gte: query.range.from, $lt: query.range.toExclusive },
  };

  if (query.categories.length > 0) {
    match[categoryField] = { $in: query.categories };
  }

  const and: Record<string, unknown>[] = [];

  if (query.q && searchFields.length > 0) {
    const regex = { $regex: escapeRegex(query.q), $options: 'i' };
    and.push({ $or: searchFields.map((field) => ({ [field]: regex })) });
  }

  and.push(...extraConditions);

  if (and.length > 0) {
    match.$and = and;
  }

  return match;
};
