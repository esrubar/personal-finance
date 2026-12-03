/** Minúsculas, sin acentos ni espacios en los extremos: "  Nómina " → "nomina". */
const normalizeText = (text: string) =>
  text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .trim();

/**
 * Indica si `text` contiene `query` sin distinguir mayúsculas ni acentos. Una búsqueda vacía
 * coincide con todo. Para listas que se filtran en el navegador.
 */
export const matchesText = (text: string | undefined, query: string) =>
  normalizeText(text ?? '').includes(normalizeText(query));
