/** Código de MongoDB cuando una escritura viola un índice único (E11000). */
const DUPLICATE_KEY_CODE = 11000;

/**
 * Indica si el error es de clave duplicada (índice único). Sirve para traducirlo a un
 * `ConflictError` con un mensaje claro en el service que conoce el índice.
 */
export const isDuplicateKeyError = (err: unknown): boolean =>
  typeof err === 'object' &&
  err !== null &&
  (err as { code?: unknown }).code === DUPLICATE_KEY_CODE;
