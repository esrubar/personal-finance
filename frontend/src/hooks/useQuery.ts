import { useEffect, useState } from 'react';
import { toError } from '../utils/toError';

interface QueryOptions<R> {
  /** Valor de `data` hasta que llega la primera respuesta. */
  initialData: R;
  /** Con `false` no se pide nada (p. ej. si aún no hay id). Por defecto, `true`. */
  enabled?: boolean;
  /** Al cambiar, se vuelven a pedir los datos. */
  refreshKey?: number;
}

/**
 * Hook genérico de lectura: pide los datos al montar y lleva su estado de carga y error.
 *
 * - Vuelve a pedirlos cuando cambian `fetcher`, `enabled` o `refreshKey`. `fetcher` se compara por
 *   referencia: usa una función del data source o memorízala con `useCallback`.
 * - Al lanzar una petición nueva, desmontar o desactivar el hook, aborta la señal de la anterior y
 *   descarta su respuesta, así una respuesta lenta nunca pisa a otra más reciente.
 * - Mientras carga mantiene los datos anteriores.
 */
export function useQuery<R>(
  fetcher: (signal: AbortSignal) => Promise<R>,
  { initialData, enabled = true, refreshKey }: QueryOptions<R>
) {
  const [data, setData] = useState<R>(initialData);
  const [loading, setLoading] = useState(enabled);
  const [error, setError] = useState<Error | null>(null);

  // Al cambiar lo que se pide, se reinician carga y error en el mismo render (no en el efecto), así
  // no hay un render intermedio con el estado de la petición anterior.
  const [request, setRequest] = useState({ fetcher, enabled, refreshKey });
  if (
    request.fetcher !== fetcher ||
    request.enabled !== enabled ||
    request.refreshKey !== refreshKey
  ) {
    setRequest({ fetcher, enabled, refreshKey });
    setLoading(enabled);
    setError(null);
  }

  useEffect(() => {
    if (!enabled) return;

    const controller = new AbortController();

    fetcher(controller.signal)
      .then((res) => {
        if (!controller.signal.aborted) setData(res);
      })
      .catch((err: unknown) => {
        if (!controller.signal.aborted) setError(toError(err));
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, [fetcher, enabled, refreshKey]);

  return { data, loading, error };
}
