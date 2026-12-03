import { useCallback } from 'react';
import { useQuery } from './useQuery';

/** Función que pide un listado; recibe la señal para cancelar la petición. */
export type ListFetcher<P, R> = (params: P, signal: AbortSignal) => Promise<R>;

/**
 * Hook genérico de lectura para listados filtrados, sobre `useQuery`.
 *
 * Vuelve a pedir los datos cuando cambian `params` (compara por referencia: memorízalos con
 * `useMemo`) o `refreshKey`. `fetcher` debe ser estable (p. ej. una función del data source).
 */
export function usePaginatedList<P, R>(fetcher: ListFetcher<P, R>, params: P, refreshKey?: number) {
  const fetchList = useCallback(
    (signal: AbortSignal) => fetcher(params, signal),
    [fetcher, params]
  );
  return useQuery<R | undefined>(fetchList, { initialData: undefined, refreshKey });
}
