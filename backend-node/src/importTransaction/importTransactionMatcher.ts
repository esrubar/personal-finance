import { parseCalendarDay } from '../utils/dateUtils';
import { BankTransaction, DuplicateLevel, DuplicateMatch } from './bankTransaction';

/** Gasto o ingreso ya guardado con el que se comparan las filas del extracto. */
export interface SavedMovement {
  _id: string;
  type: 'income' | 'expense';
  amount: number;
  categoryId: string;
  transactionDate?: Date;
  description?: string;
}

/** Días de diferencia que se admiten entre el extracto y un movimiento con descripción parecida. */
export const MAX_DAYS_APART = 3;
/** Parte de las palabras de la descripción más corta que tienen que estar en la otra. */
export const MIN_SHARED_WORDS = 0.6;

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Palabras que aparecen en muchos movimientos distintos y no dicen de quién es cada uno. Incluye los
 * meses: "Nómina noviembre" y "Nómina diciembre" son el mismo concepto.
 */
const GENERIC_WORDS = new Set(
  (
    'compra compras pago pagos tarjeta tarj recibo recibos transferencia transf bizum cargo abono ' +
    'adeudo domiciliacion domiciliado operacion movimiento concepto ref referencia num ' +
    'de del la el las los en a al con por para y e o su favor sa sl slu sau es esp www com ' +
    'enero febrero marzo abril mayo junio julio agosto septiembre octubre noviembre diciembre ' +
    'ene feb mar abr may jun jul ago sep sept oct nov dic'
  ).split(' '),
);

/** Minúsculas, sin acentos y con un solo espacio entre palabras: "Nómina, S.L." → "nomina s l". */
const normalize = (text: string) =>
  text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();

/** Descripción preparada para comparar. */
interface Description {
  text: string;
  words: Set<string>;
}

/**
 * Palabras que identifican el movimiento: sin las que llevan números (tarjetas, referencias,
 * fechas), las de una letra ni las genéricas. Si solo había genéricas ("Transferencia"), se usan
 * esas.
 */
export const parseDescription = (description = ''): Description => {
  const text = normalize(description);
  const candidates = text.split(' ').filter((word) => word.length > 1 && !/\p{N}/u.test(word));
  const specific = candidates.filter((word) => !GENERIC_WORDS.has(word));
  return { text, words: new Set(specific.length > 0 ? specific : candidates) };
};

/**
 * Parecido entre dos descripciones, de 0 (distintas) a 1 (iguales). Es 0 si no comparten al menos
 * `MIN_SHARED_WORDS` de las palabras de la más corta; si llegan, cuantas más palabras tengan en
 * común y menos de sobra, mayor.
 */
export const similarity = (a: Description, b: Description): number => {
  if (a.text === b.text) return a.text ? 1 : 0;
  if (a.words.size === 0 || b.words.size === 0) return 0;

  const shared = [...a.words].filter((word) => b.words.has(word)).length;
  if (shared / Math.min(a.words.size, b.words.size) < MIN_SHARED_WORDS) return 0;
  return (2 * shared) / (a.words.size + b.words.size);
};

/** Día de calendario (00:00 UTC) de una fecha `DD/MM/YYYY` del extracto. */
const parseBankDate = (date: string | null): Date | null =>
  date ? parseCalendarDay(date.split('/').reverse().join('-')) : null;

/** Solo se comparan movimientos del mismo tipo y con el mismo importe, en céntimos. */
const amountKey = (type: string, amount: number) => `${type}:${Math.round(amount * 100)}`;

interface Candidate {
  tempId: string;
  movement: SavedMovement;
  level: DuplicateLevel;
  daysApart: number;
  score: number;
}

/**
 * Busca qué filas del extracto ya están guardadas, siempre con el mismo tipo e importe:
 * - `probable`: descripción parecida y como mucho `MAX_DAYS_APART` días de diferencia.
 * - `possible`: la misma fecha, con otra descripción.
 *
 * Cada movimiento guardado cuenta para una sola fila (dos cafés iguales con uno guardado dan un
 * duplicado) y se reparte primero entre las coincidencias más claras. Devuelve las que tienen
 * duplicado, por su `tempId`.
 */
export const findDuplicates = (
  transactions: BankTransaction[],
  movements: SavedMovement[],
): Map<string, DuplicateMatch> => {
  const movementsByAmount = new Map<string, SavedMovement[]>();
  for (const movement of movements) {
    const key = amountKey(movement.type, movement.amount);
    const group = movementsByAmount.get(key);
    if (group) group.push(movement);
    else movementsByAmount.set(key, [movement]);
  }

  const candidates: Candidate[] = [];
  for (const { tempId, type, amount, date, description } of transactions) {
    const day = parseBankDate(date);
    if (!type || amount === null || !day) continue;
    const parsed = parseDescription(description);

    for (const movement of movementsByAmount.get(amountKey(type, amount)) ?? []) {
      if (!movement.transactionDate) continue;
      const daysApart = Math.abs(day.getTime() - movement.transactionDate.getTime()) / DAY_MS;
      if (daysApart > MAX_DAYS_APART) continue;

      const score = similarity(parsed, parseDescription(movement.description));
      if (score > 0) candidates.push({ tempId, movement, level: 'probable', daysApart, score });
      else if (daysApart === 0)
        candidates.push({ tempId, movement, level: 'possible', daysApart, score });
    }
  }

  const rank = (level: DuplicateLevel) => (level === 'probable' ? 0 : 1);
  candidates.sort(
    (a, b) => rank(a.level) - rank(b.level) || a.daysApart - b.daysApart || b.score - a.score,
  );

  const duplicates = new Map<string, DuplicateMatch>();
  const usedMovements = new Set<string>();
  for (const { tempId, movement, level } of candidates) {
    if (duplicates.has(tempId) || usedMovements.has(movement._id)) continue;
    usedMovements.add(movement._id);
    duplicates.set(tempId, {
      level,
      movement: {
        _id: movement._id,
        description: movement.description,
        transactionDate: movement.transactionDate,
      },
    });
  }
  return duplicates;
};

/**
 * Prepara la sugerencia de categoría: la del movimiento guardado del mismo tipo con la descripción
 * más parecida y, a igual parecido, la del más reciente. Solo sugiere categorías de
 * `enabledCategoryIds`. `movements` tiene que venir del más reciente al más antiguo.
 */
export const createCategorySuggester = (
  movements: SavedMovement[],
  enabledCategoryIds: Set<string>,
) => {
  // De cada descripción basta el último movimiento: así no se recorre todo el historial por fila
  const latest = new Map<string, { movement: SavedMovement; parsed: Description }>();
  for (const movement of movements) {
    if (!enabledCategoryIds.has(movement.categoryId)) continue;
    const parsed = parseDescription(movement.description);
    const key = `${movement.type}:${parsed.text}`;
    if (parsed.text && !latest.has(key)) latest.set(key, { movement, parsed });
  }

  return ({ type, description }: Pick<BankTransaction, 'type' | 'description'>): string | null => {
    const target = parseDescription(description);
    let best: { categoryId: string; score: number } | null = null;
    for (const { movement, parsed } of latest.values()) {
      if (movement.type !== type) continue;
      const score = similarity(target, parsed);
      if (score > (best?.score ?? 0)) best = { categoryId: movement.categoryId, score };
    }
    return best?.categoryId ?? null;
  };
};
