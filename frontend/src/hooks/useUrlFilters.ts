import { useCallback, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import dayjs from 'dayjs';

/**
 * Definición de un filtro guardado en la URL.
 * - `parse`: valores de la URL (`searchParams.getAll(name)`) → valor; si no son válidos, `defaultValue`.
 * - `serialize`: valor → valores de la URL; el valor por defecto no se escribe.
 * - `toParams`: valor → parámetros para la API (por defecto `{ [name]: valor }` si no está vacío).
 */
export interface FilterField<T> {
  defaultValue: T;
  parse: (values: string[]) => T;
  serialize: (value: T) => string[];
  toParams?: (value: T, name: string) => Record<string, unknown>;
}

// `any` es necesario: cada campo tiene su propio tipo y `FilterField<unknown>` no los admite
// (`serialize` recibe el valor, así que el tipo no es covariante)
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type FilterSchema = Record<string, FilterField<any>>;

export type FilterValues<S extends FilterSchema> = {
  [K in keyof S]: S[K]['defaultValue'];
};

/** Parámetros para la API: paginación más lo que aporte cada filtro. */
export type ListApiParams = { page: number; limit: number } & Record<string, unknown>;

const PAGE_KEY = 'page';
const LIMIT_KEY = 'limit';
const MAX_LIMIT = 100;
const MONTH_FORMAT = 'YYYY-MM';

const isEmpty = (value: unknown) =>
  value === undefined || value === '' || (Array.isArray(value) && value.length === 0);

// --- Tipos de filtro ---

/**
 * Mes `AAAA-MM`. `undefined` significa "sin elegir" y la API usa el mes actual.
 * Para la API se traduce a `from`/`to` (primer y último día del mes).
 */
export const monthField = (): FilterField<string | undefined> => ({
  defaultValue: undefined,
  parse: ([value]) =>
    value && /^\d{4}-\d{2}$/.test(value) && dayjs(`${value}-01`).format(MONTH_FORMAT) === value
      ? value
      : undefined,
  serialize: (value) => (value ? [value] : []),
  toParams: (value) => {
    if (!value) return {};
    const start = dayjs(`${value}-01`);
    return { from: start.format('YYYY-MM-DD'), to: start.endOf('month').format('YYYY-MM-DD') };
  },
});

/** Varios valores (p. ej. ids de categoría), repetidos en la URL: `?category=a&category=b`. */
export const multiField = (): FilterField<string[]> => ({
  defaultValue: [],
  parse: (values) => values.filter(Boolean),
  serialize: (value) => value,
});

/** Texto libre (p. ej. búsqueda). */
export const textField = (): FilterField<string> => ({
  defaultValue: '',
  parse: ([value]) => value?.trim() ?? '',
  serialize: (value) => (value.trim() ? [value.trim()] : []),
});

/** Uno de un conjunto cerrado de valores. */
export const enumField = <const V extends readonly string[]>(
  values: V,
  defaultValue: V[number]
): FilterField<V[number]> => ({
  defaultValue,
  parse: ([value]) => (values.includes(value) ? value : defaultValue),
  serialize: (value) => (value === defaultValue ? [] : [value]),
});

const parsePositiveInt = (value: string | null, fallback: number, max = Infinity) => {
  if (!value || !/^\d+$/.test(value) || Number(value) < 1) return fallback;
  return Math.min(Number(value), max);
};

/**
 * Estado de filtros y paginación de una tabla guardado en la URL (`useSearchParams`): se puede
 * compartir el enlace, recargar y usar atrás/adelante.
 *
 * - `filters`: valores actuales según `schema` (los ausentes o no válidos, con su valor por defecto).
 * - `setFilter` / `setFilters`: cambian filtros y vuelven a la página 1.
 * - `setPagination(page, limit)`: cambia la página; si cambia `limit`, vuelve a la página 1.
 * - `clear()`: quita todos los filtros (mantiene `limit`).
 * - `apiParams`: `{ page, limit, ...filtros }` listos para la API, con referencia estable mientras
 *   no cambie la URL (sirve directamente como `params` de `usePaginatedList`).
 */
export function useUrlFilters<S extends FilterSchema>(schema: S, { defaultLimit = 10 } = {}) {
  const [searchParams, setSearchParams] = useSearchParams();
  const query = searchParams.toString();

  const state = useMemo(() => {
    const params = new URLSearchParams(query);
    const filters = Object.fromEntries(
      Object.entries(schema).map(([name, field]) => [name, field.parse(params.getAll(name))])
    ) as FilterValues<S>;
    const page = parsePositiveInt(params.get(PAGE_KEY), 1);
    const limit = parsePositiveInt(params.get(LIMIT_KEY), defaultLimit, MAX_LIMIT);

    const apiParams: ListApiParams = { page, limit };
    for (const [name, field] of Object.entries(schema)) {
      const value = filters[name];
      if (field.toParams) Object.assign(apiParams, field.toParams(value, name));
      else if (!isEmpty(value) && value !== field.defaultValue) apiParams[name] = value;
    }

    const hasActiveFilters = Object.entries(schema).some(
      ([name, field]) => field.serialize(filters[name]).length > 0
    );

    return { filters, page, limit, apiParams, hasActiveFilters };
    // `schema` se define una vez por página; solo la URL cambia entre renders
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query, defaultLimit]);

  /** Escribe en la URL los filtros indicados (vuelve a la página 1). */
  const setFilters = useCallback(
    (changes: Partial<FilterValues<S>>) => {
      setSearchParams((prev) => {
        const next = new URLSearchParams(prev);
        for (const [name, value] of Object.entries(changes)) {
          const field = schema[name];
          if (!field) continue;
          next.delete(name);
          field.serialize(value).forEach((v) => next.append(name, v));
        }
        next.delete(PAGE_KEY);
        return next;
      });
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [setSearchParams]
  );

  const setFilter = useCallback(
    <K extends keyof S>(name: K, value: FilterValues<S>[K]) =>
      setFilters({ [name]: value } as unknown as Partial<FilterValues<S>>),
    [setFilters]
  );

  const setPagination = useCallback(
    (page: number, limit: number) => {
      setSearchParams((prev) => {
        const next = new URLSearchParams(prev);
        const currentLimit = parsePositiveInt(prev.get(LIMIT_KEY), defaultLimit, MAX_LIMIT);
        const nextPage = limit !== currentLimit ? 1 : page;

        if (nextPage > 1) next.set(PAGE_KEY, String(nextPage));
        else next.delete(PAGE_KEY);
        if (limit !== defaultLimit) next.set(LIMIT_KEY, String(limit));
        else next.delete(LIMIT_KEY);
        return next;
      });
    },
    [setSearchParams, defaultLimit]
  );

  const clear = useCallback(() => {
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      Object.keys(schema).forEach((name) => next.delete(name));
      next.delete(PAGE_KEY);
      return next;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [setSearchParams]);

  return { ...state, setFilter, setFilters, setPagination, clear };
}
