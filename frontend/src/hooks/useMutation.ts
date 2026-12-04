import { useState } from 'react';
import { toError } from '../utils/toError';

/**
 * Hook genérico de escritura: ejecuta `mutationFn` y lleva su estado de carga y error.
 *
 * `mutate` recibe los mismos argumentos que `mutationFn` y devuelve su resultado. Si falla, guarda
 * el error y lo relanza, para que quien llama pueda mostrarlo.
 */
export function useMutation<Args extends unknown[], R>(mutationFn: (...args: Args) => Promise<R>) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<Error | null>(null);

  const mutate = async (...args: Args): Promise<R> => {
    setLoading(true);
    setError(null);
    try {
      return await mutationFn(...args);
    } catch (err) {
      setError(toError(err));
      throw err;
    } finally {
      setLoading(false);
    }
  };

  return { mutate, loading, error };
}
