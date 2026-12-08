/** Convierte en `Error` cualquier valor capturado en un `catch`. */
export const toError = (err: unknown): Error =>
  err instanceof Error ? err : new Error(String(err));

/** Mensaje del error; los de la API ya traen el del backend (ver `api/axios.ts`). */
export const getErrorMessage = (err: unknown, fallback: string): string =>
  toError(err).message || fallback;
