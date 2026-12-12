import { afterEach, beforeEach } from 'vitest';

/**
 * Zonas horarias del servidor con las que se repiten los tests de fechas: UTC (Vercel) y
 * Europe/Madrid (local). El resultado tiene que ser el mismo en las dos.
 */
export const SERVER_TIME_ZONES = ['UTC', 'Europe/Madrid'];

/** Fija `process.env.TZ` durante cada test del bloque y la restaura después. */
export const useServerTimeZone = (zone: string) => {
  const original = process.env.TZ;
  beforeEach(() => {
    process.env.TZ = zone;
  });
  afterEach(() => {
    // Asignar `undefined` dejaría TZ con el texto "undefined" y Node sin zona horaria
    if (original === undefined) delete process.env.TZ;
    else process.env.TZ = original;
  });
};
