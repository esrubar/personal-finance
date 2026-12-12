/** Zona horaria si no se define `APP_TIMEZONE`. */
export const DEFAULT_APP_TIMEZONE = 'Europe/Madrid';

/** Comprueba que `value` es una zona IANA válida (`Europe/Madrid`, `UTC`...). */
const isValidTimeZone = (value: string) => {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: value });
    return true;
  } catch {
    return false;
  }
};

/** Zona de `APP_TIMEZONE`; sin la variable (o vacía) se usa la de por defecto. */
export const parseAppTimeZone = (value: string | undefined): string => {
  const zone = value?.trim();
  if (!zone) return DEFAULT_APP_TIMEZONE;
  if (!isValidTimeZone(zone)) {
    throw new Error(`APP_TIMEZONE no es una zona horaria válida: "${zone}"`);
  }
  return zone;
};

let cached: { value: string | undefined; zone: string } | undefined;

/**
 * Zona horaria de la app (`APP_TIMEZONE`, por defecto Europe/Madrid). Las fechas de los
 * movimientos son días de calendario (00:00 UTC) y no dependen de ninguna zona; esta solo decide
 * qué día es "hoy" y a qué día corresponde una fecha que llega con hora (p. ej. de un cliente
 * antiguo). Es independiente de la zona del servidor.
 *
 * Se lee al usarla y no al importar el módulo porque `index.ts` carga el `.env` después de los
 * imports.
 */
export const appTimeZone = (): string => {
  const value = process.env.APP_TIMEZONE;
  if (!cached || cached.value !== value) cached = { value, zone: parseAppTimeZone(value) };
  return cached.zone;
};
