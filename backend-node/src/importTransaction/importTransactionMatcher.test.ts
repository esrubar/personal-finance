import { describe, expect, it } from 'vitest';
import { day } from '../../test/helpers';
import { BankTransaction } from './bankTransaction';
import {
  createCategorySuggester,
  findDuplicates,
  parseDescription,
  SavedMovement,
  similarity,
} from './importTransactionMatcher';

const row = (data: Partial<BankTransaction> = {}): BankTransaction => ({
  tempId: 'row',
  date: '05/03/2026',
  description: 'Mercadona',
  amount: 45.3,
  currency: 'EUR',
  type: 'expense',
  raw: [],
  ...data,
});

const saved = (data: Partial<SavedMovement> = {}): SavedMovement => ({
  _id: 'saved',
  type: 'expense',
  amount: 45.3,
  categoryId: 'food',
  transactionDate: day('2026-03-05'),
  description: 'Mercadona',
  ...data,
});

const score = (a: string, b: string) => similarity(parseDescription(a), parseDescription(b));

describe('similarity', () => {
  it.each([
    ['Mercadona', 'MERCADONA'],
    ['Nómina', 'nomina'],
    ['Compra tarj. 1234 MERCADONA VALENCIA', 'Mercadona'],
    ['Recibo Iberdrola 03/2026', 'Recibo Iberdrola 04/2026'],
    ['Nómina noviembre', 'Nómina dic 2026'],
    ['Transferencia', 'transferencia'],
    ['4567', '4567'],
  ])('"%s" y "%s" son parecidas', (a, b) => {
    expect(score(a, b)).toBeGreaterThan(0);
  });

  it.each([
    ['Mercadona', 'Carrefour'],
    ['Bizum de Ana', 'Bizum de Luis'],
    ['Compra tarjeta 1234 Zara', 'Compra tarjeta 1234 Ikea'],
    ['Restaurante Casa Pepe', 'Restaurante Bar Manolo'],
    ['4567', '8901'],
    ['', ''],
  ])('"%s" y "%s" no son parecidas', (a, b) => {
    expect(score(a, b)).toBe(0);
  });

  it('puntúa más la descripción igual que la que solo la contiene', () => {
    expect(score('Amazon', 'Amazon')).toBeGreaterThan(score('Amazon', 'Amazon Prime Video'));
  });
});

describe('findDuplicates', () => {
  const levelOf = (transaction: BankTransaction, movement: SavedMovement) =>
    findDuplicates([transaction], [movement]).get(transaction.tempId)?.level;

  it('devuelve el movimiento guardado con el que coincide', () => {
    expect(findDuplicates([row()], [saved()]).get('row')).toEqual({
      level: 'probable',
      movement: {
        _id: 'saved',
        description: 'Mercadona',
        transactionDate: day('2026-03-05'),
      },
    });
  });

  it.each([
    ['2026-03-02', 'probable'],
    ['2026-03-08', 'probable'],
    ['2026-03-01', undefined],
    ['2026-03-09', undefined],
  ])('con descripción parecida y guardado el %s es %s', (date, level) => {
    expect(levelOf(row(), saved({ transactionDate: day(date) }))).toBe(level);
  });

  it('reconoce un gasto del día 1 guardado en el último día del mes anterior', () => {
    expect(
      levelOf(row({ date: '01/03/2026' }), saved({ transactionDate: day('2026-02-28') })),
    ).toBe('probable');
  });

  it('con otra descripción solo es posible si es el mismo día', () => {
    const other = { description: 'Cena con Ana' };

    expect(levelOf(row(), saved(other))).toBe('possible');
    expect(levelOf(row(), saved({ description: undefined }))).toBe('possible');
    expect(levelOf(row(), saved({ ...other, transactionDate: day('2026-03-06') }))).toBeUndefined();
  });

  it('no coincide con otro importe ni con otro tipo', () => {
    expect(levelOf(row(), saved({ amount: 45.31 }))).toBeUndefined();
    expect(levelOf(row(), saved({ type: 'income' }))).toBeUndefined();
  });

  it('compara el importe en céntimos, sin errores de coma flotante', () => {
    expect(levelOf(row({ amount: 0.3 }), saved({ amount: 0.1 + 0.2 }))).toBe('probable');
  });

  it('un movimiento guardado cuenta para una sola fila', () => {
    const rows = [row({ tempId: 'a' }), row({ tempId: 'b' })];

    expect([...findDuplicates(rows, [saved()]).keys()]).toEqual(['a']);
    expect(findDuplicates(rows, [saved(), saved({ _id: 'saved-2' })]).size).toBe(2);
  });

  it('si hay varias filas candidatas elige la de la misma fecha, aunque vaya después', () => {
    const rows = [row({ tempId: 'before', date: '04/03/2026' }), row({ tempId: 'same' })];

    expect([...findDuplicates(rows, [saved()]).keys()]).toEqual(['same']);
  });

  it('una coincidencia probable tiene prioridad sobre una posible', () => {
    const rows = [
      row({ tempId: 'other', description: 'Gasolinera' }),
      row({ tempId: 'alike', date: '06/03/2026' }),
    ];

    expect([...findDuplicates(rows, [saved()]).keys()]).toEqual(['alike']);
  });

  it.each([{ date: null }, { amount: null }, { type: null }, { date: '31/02/2026' }])(
    'ignora una fila incompleta o con fecha imposible (%o)',
    (data) => {
      expect(findDuplicates([row(data)], [saved()]).size).toBe(0);
    },
  );

  it('ignora los movimientos guardados sin fecha', () => {
    expect(levelOf(row(), saved({ transactionDate: undefined }))).toBeUndefined();
  });
});

describe('createCategorySuggester', () => {
  const enabled = new Set(['food', 'home', 'salary']);
  const suggest = (movements: SavedMovement[], data: Partial<BankTransaction> = {}) =>
    createCategorySuggester(movements, enabled)(row(data));

  it('usa la categoría del último movimiento con esa descripción', () => {
    const movements = [
      saved({ categoryId: 'home', transactionDate: day('2026-02-10') }),
      saved({ categoryId: 'food', transactionDate: day('2026-01-10') }),
    ];

    expect(suggest(movements)).toBe('home');
  });

  it('prefiere la descripción más parecida aunque sea más antigua', () => {
    const movements = [
      saved({ categoryId: 'home', description: 'Mercadona droguería limpieza' }),
      saved({ categoryId: 'food', description: 'Mercadona' }),
    ];

    expect(suggest(movements)).toBe('food');
  });

  it('salta las categorías desactivadas y usa la anterior activa', () => {
    const movements = [saved({ categoryId: 'disabled' }), saved({ categoryId: 'food' })];

    expect(suggest(movements)).toBe('food');
  });

  it('solo mira los movimientos del mismo tipo', () => {
    expect(suggest([saved({ type: 'income', categoryId: 'salary' })])).toBeNull();
  });

  it('no sugiere nada si no hay ninguna descripción parecida', () => {
    expect(suggest([saved()], { description: 'Ikea' })).toBeNull();
    expect(suggest([saved({ description: '' })], { description: '' })).toBeNull();
  });
});
