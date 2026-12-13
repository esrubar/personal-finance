/**
 * Clave para comparar nombres de tags con el mismo criterio que el backend (`toTagNameKey`): sin
 * mayúsculas, acentos ni espacios repetidos. La "ñ" se mantiene porque es otra letra.
 */
const toTagNameKey = (name: string): string =>
  name
    .normalize('NFC')
    .toLowerCase()
    .replace(/[^ñ]/g, (char) => char.normalize('NFD').replace(/\p{M}/gu, ''))
    .replace(/\s+/g, ' ')
    .trim();

/** Indica si el backend trataría los dos nombres como el mismo tag. */
export const isSameTagName = (a: string, b: string) => toTagNameKey(a) === toTagNameKey(b);
