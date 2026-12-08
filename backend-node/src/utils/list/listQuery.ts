import dayjs, { Dayjs } from 'dayjs';
import { Types } from 'mongoose';
import { BadRequestError } from '../../errors/errors';
import { isObjectId } from '../objectIdValidator';

export const DEFAULT_LIMIT = 10;
export const MAX_LIMIT = 100;
export const MAX_SEARCH_LENGTH = 100;

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const DATE_FORMAT = 'YYYY-MM-DD';

/** Parser de un filtro propio de un recurso: recibe el valor crudo de la query. */
export type ExtraParser<T> = (raw: unknown, name: string) => T;

export interface ListRange {
  /** Inicio del rango (incluido). */
  from: Date;
  /** Fin del rango (excluido): el día siguiente a `to`, para usar con `$lt`. */
  toExclusive: Date;
  /** El rango aplicado tal y como se devuelve al cliente (`to` incluido). */
  label: { from: string; to: string };
}

export interface ListQuery {
  page: number;
  limit: number;
  skip: number;
  range: ListRange;
  categories: Types.ObjectId[];
  q?: string;
}

export type ParsedListQuery<E extends Record<string, ExtraParser<unknown>>> = ListQuery & {
  [K in keyof E]: ReturnType<E[K]>;
};

/** Un único valor de la query: si llega repetido (`?a=1&a=2`) es un error. */
const single = (raw: unknown, name: string): string | undefined => {
  if (raw === undefined || raw === '') return undefined;
  if (typeof raw !== 'string') {
    throw new BadRequestError(`El parámetro "${name}" solo admite un valor`);
  }
  return raw;
};

const parsePositiveInt = (raw: unknown, name: string, fallback: number): number => {
  const value = single(raw, name);
  if (value === undefined) return fallback;
  if (!/^\d+$/.test(value) || Number(value) < 1) {
    throw new BadRequestError(`El parámetro "${name}" debe ser un entero mayor que 0`);
  }
  return Number(value);
};

const parseDate = (raw: unknown, name: string): Dayjs | undefined => {
  const value = single(raw, name);
  if (value === undefined) return undefined;
  // dayjs interpreta 'AAAA-MM-DD' como medianoche en la zona horaria local
  const date = dayjs(value);
  // El formato de vuelta descarta fechas imposibles que dayjs desborda (p. ej. 2026-02-30)
  if (!ISO_DATE.test(value) || !date.isValid() || date.format(DATE_FORMAT) !== value) {
    throw new BadRequestError(`El parámetro "${name}" debe ser una fecha con formato AAAA-MM-DD`);
  }
  return date;
};

/**
 * Rango de fechas. Sin `from` se usa el inicio del mes actual; sin `to`, el último día del mes
 * de `from`. Así, sin parámetros se obtiene el mes actual completo.
 */
const parseRange = (rawFrom: unknown, rawTo: unknown): ListRange => {
  const start = parseDate(rawFrom, 'from') ?? dayjs().startOf('month');
  const end = parseDate(rawTo, 'to') ?? start.endOf('month').startOf('day');

  if (end.isBefore(start)) {
    throw new BadRequestError('La fecha "to" no puede ser anterior a "from"');
  }

  return {
    from: start.toDate(),
    toExclusive: end.add(1, 'day').toDate(),
    label: { from: start.format(DATE_FORMAT), to: end.format(DATE_FORMAT) },
  };
};

/** `category` puede llegar como string (un valor) o array (`?category=a&category=b`). */
const parseCategories = (raw: unknown): Types.ObjectId[] => {
  if (raw === undefined || raw === '') return [];
  const values = Array.isArray(raw) ? raw : [raw];
  return values.map((value) => {
    if (typeof value !== 'string' || !isObjectId(value.trim())) {
      throw new BadRequestError(`La categoría "${String(value)}" no es un identificador válido`);
    }
    return new Types.ObjectId(value.trim());
  });
};

const parseSearch = (raw: unknown): string | undefined => {
  const value = single(raw, 'q')?.trim();
  if (!value) return undefined;
  if (value.length > MAX_SEARCH_LENGTH) {
    throw new BadRequestError(`La búsqueda no puede superar ${MAX_SEARCH_LENGTH} caracteres`);
  }
  return value;
};

/** Parser para filtros con un conjunto cerrado de valores, p. ej. `project=all|only|exclude`. */
export const oneOf =
  <const V extends readonly string[]>(values: V, fallback: V[number]): ExtraParser<V[number]> =>
  (raw, name) => {
    const value = single(raw, name);
    if (value === undefined) return fallback;
    if (!values.includes(value)) {
      throw new BadRequestError(`El parámetro "${name}" debe ser uno de: ${values.join(', ')}`);
    }
    return value as V[number];
  };

/**
 * Lee y valida los parámetros comunes de un listado (`page`, `limit`, `from`, `to`, `category`,
 * `q`) más los filtros propios del recurso (`extras`). Lanza `BadRequestError` si algo no es válido.
 * `limit` se limita a `MAX_LIMIT`.
 */
export const parseListQuery = <
  E extends Record<string, ExtraParser<unknown>> = Record<never, never>,
>(
  raw: Record<string, unknown>,
  extras: E = {} as E,
): ParsedListQuery<E> => {
  const page = parsePositiveInt(raw.page, 'page', 1);
  const limit = Math.min(parsePositiveInt(raw.limit, 'limit', DEFAULT_LIMIT), MAX_LIMIT);

  const parsedExtras = Object.fromEntries(
    Object.entries(extras).map(([name, parser]) => [name, parser(raw[name], name)]),
  ) as { [K in keyof E]: ReturnType<E[K]> };

  return {
    page,
    limit,
    skip: (page - 1) * limit,
    range: parseRange(raw.from, raw.to),
    categories: parseCategories(raw.category),
    q: parseSearch(raw.q),
    ...parsedExtras,
  };
};
