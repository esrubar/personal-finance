import { MemoryStore, rateLimit } from 'express-rate-limit';

// Mismo formato `{ message }` que el resto de errores de la API
const TOO_MANY_ATTEMPTS = { message: 'Demasiados intentos. Vuelve a intentarlo más tarde.' };

// En Vercel cada instancia tiene su propia memoria, así que el límite es por instancia: frena la
// fuerza bruta pero no es exacto.
const loginStore = new MemoryStore();
const registerStore = new MemoryStore();

/** Login: 10 intentos fallidos por IP cada 15 minutos (los correctos no cuentan). */
export const loginRateLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  skipSuccessfulRequests: true,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: TOO_MANY_ATTEMPTS,
  store: loginStore,
});

/** Registro: 5 peticiones por IP cada hora. */
export const registerRateLimit = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 5,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: TOO_MANY_ATTEMPTS,
  store: registerStore,
});

/** Vacía los contadores. Solo para tests. */
export const resetAuthRateLimits = async () => {
  await Promise.all([loginStore.resetAll(), registerStore.resetAll()]);
};
