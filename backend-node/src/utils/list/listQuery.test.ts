import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Types } from 'mongoose';
import { MAX_LIMIT, oneOf, parseListQuery } from './listQuery';
import { HttpError } from '../../errors/httpError';

const expectBadRequest = (fn: () => unknown, message: RegExp) => {
  try {
    fn();
  } catch (err) {
    expect(err).toBeInstanceOf(HttpError);
    expect((err as HttpError).status).toBe(400);
    expect((err as HttpError).message).toMatch(message);
    return;
  }
  throw new Error('Se esperaba un HttpError 400');
};

describe('parseListQuery', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 1, 14, 10, 30)); // 14 de febrero de 2026, hora local
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  describe('valores por defecto', () => {
    it('sin parámetros: página 1, 10 elementos, mes actual y sin filtros', () => {
      const query = parseListQuery({});

      expect(query).toMatchObject({ page: 1, limit: 10, skip: 0, categories: [], q: undefined });
      expect(query.range.label).toEqual({ from: '2026-02-01', to: '2026-02-28' });
      expect(query.range.from).toEqual(new Date(2026, 1, 1));
      expect(query.range.toExclusive).toEqual(new Date(2026, 2, 1));
    });

    it('trata los valores vacíos como ausentes', () => {
      const query = parseListQuery({ page: '', limit: '', from: '', to: '', category: '', q: '' });

      expect(query).toMatchObject({ page: 1, limit: 10, categories: [], q: undefined });
      expect(query.range.label).toEqual({ from: '2026-02-01', to: '2026-02-28' });
    });
  });

  describe('paginación', () => {
    it('calcula skip a partir de page y limit', () => {
      expect(parseListQuery({ page: '3', limit: '20' })).toMatchObject({
        page: 3,
        limit: 20,
        skip: 40,
      });
    });

    it(`limita limit a ${MAX_LIMIT}`, () => {
      expect(parseListQuery({ limit: '5000' }).limit).toBe(MAX_LIMIT);
    });

    it.each([
      ['page', '0'],
      ['page', '-1'],
      ['page', 'abc'],
      ['limit', '1.5'],
      ['limit', '0'],
    ])('rechaza %s=%s', (name, value) => {
      expectBadRequest(() => parseListQuery({ [name]: value }), new RegExp(`"${name}"`));
    });

    it('rechaza un parámetro de un solo valor que llega repetido', () => {
      expectBadRequest(() => parseListQuery({ page: ['1', '2'] }), /solo admite un valor/);
    });
  });

  describe('rango de fechas', () => {
    it('solo from: hasta el final del mes de from', () => {
      expect(parseListQuery({ from: '2025-11-10' }).range.label).toEqual({
        from: '2025-11-10',
        to: '2025-11-30',
      });
    });

    it('from y to: to es inclusivo y toExclusive es el día siguiente', () => {
      const { range } = parseListQuery({ from: '2025-01-01', to: '2025-12-31' });

      expect(range.label).toEqual({ from: '2025-01-01', to: '2025-12-31' });
      expect(range.from).toEqual(new Date(2025, 0, 1));
      expect(range.toExclusive).toEqual(new Date(2026, 0, 1));
    });

    it('acepta un rango de un solo día', () => {
      const { range } = parseListQuery({ from: '2026-02-10', to: '2026-02-10' });

      expect(range.toExclusive).toEqual(new Date(2026, 1, 11));
    });

    it.each(['2026-13-01', '2026-02-30', '01/02/2026', '2026-2-1', 'hoy'])(
      'rechaza la fecha %s',
      (value) => {
        expectBadRequest(() => parseListQuery({ from: value }), /AAAA-MM-DD/);
      },
    );

    it('rechaza to anterior a from', () => {
      expectBadRequest(
        () => parseListQuery({ from: '2026-02-10', to: '2026-02-09' }),
        /no puede ser anterior/,
      );
    });
  });

  describe('categorías', () => {
    const idA = new Types.ObjectId().toString();
    const idB = new Types.ObjectId().toString();

    it('acepta un único valor como string', () => {
      expect(parseListQuery({ category: idA }).categories).toEqual([new Types.ObjectId(idA)]);
    });

    it('acepta varios valores como array', () => {
      expect(parseListQuery({ category: [idA, ` ${idB} `] }).categories).toEqual([
        new Types.ObjectId(idA),
        new Types.ObjectId(idB),
      ]);
    });

    it('rechaza identificadores no válidos', () => {
      expectBadRequest(() => parseListQuery({ category: [idA, 'no-es-un-id'] }), /no-es-un-id/);
    });
  });

  describe('búsqueda', () => {
    it('recorta espacios y descarta la búsqueda vacía', () => {
      expect(parseListQuery({ q: '  mercadona ' }).q).toBe('mercadona');
      expect(parseListQuery({ q: '   ' }).q).toBeUndefined();
    });

    it('rechaza búsquedas demasiado largas', () => {
      expectBadRequest(() => parseListQuery({ q: 'a'.repeat(101) }), /no puede superar/);
    });
  });

  describe('filtros propios del recurso', () => {
    const extras = { project: oneOf(['all', 'only', 'exclude'] as const, 'all') };

    it('usa el valor por defecto si no llega', () => {
      expect(parseListQuery({}, extras).project).toBe('all');
    });

    it('devuelve el valor recibido si es válido', () => {
      expect(parseListQuery({ project: 'only' }, extras).project).toBe('only');
    });

    it('rechaza valores fuera del conjunto', () => {
      expectBadRequest(
        () => parseListQuery({ project: 'todos' }, extras),
        /"project" debe ser uno de: all, only, exclude/,
      );
    });
  });
});
