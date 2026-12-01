import { useEffect, useState } from 'react';

/** Función que pide un listado; recibe la señal para cancelar la petición. */
export type ListFetcher<P, R> = (params: P, signal: AbortSignal) => Promise<R>;

/**
 * Hook genérico de lectura para listados filtrados.
 *
 * - Vuelve a pedir los datos cuando cambian `params` (compara por referencia: memorízalos con
 *   `useMemo`) o `refreshKey`. `fetcher` debe ser estable (p. ej. una función del data source).
 * - Cancela la petición anterior al lanzar una nueva y descarta su respuesta, así una respuesta
 *   lenta nunca pisa a otra más reciente.
 * - Mientras carga mantiene los datos anteriores, para que la tabla no se vacíe al filtrar.
 */
export function usePaginatedList<P, R>(fetcher: ListFetcher<P, R>, params: P, refreshKey?: number) {
  const [data, setData] = useState<R>();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(null);

    fetcher(params, controller.signal)
      .then((res) => {
        if (!controller.signal.aborted) setData(res);
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
        setError(err instanceof Error ? err : new Error(String(err)));
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, [fetcher, params, refreshKey]);

  return { data, loading, error };
}
