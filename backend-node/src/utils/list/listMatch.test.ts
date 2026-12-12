import { describe, expect, it } from 'vitest';
import { Types } from 'mongoose';
import { buildListMatch, escapeRegex } from './listMatch';
import { day } from '../../../test/helpers';

const range = {
  from: day('2026-02-01'),
  toExclusive: day('2026-03-01'),
  label: { from: '2026-02-01', to: '2026-02-28' },
};

describe('buildListMatch', () => {
  it('sin filtros: solo usuario y rango de fechas', () => {
    expect(buildListMatch({ range, categories: [] }, { userName: 'alice' })).toEqual({
      'auditable.createdBy': 'alice',
      transactionDate: { $gte: range.from, $lt: range.toExclusive },
    });
  });

  it('filtra por categorías con $in', () => {
    const categories = [new Types.ObjectId(), new Types.ObjectId()];

    const match = buildListMatch({ range, categories }, { userName: 'alice' });

    expect(match.category).toEqual({ $in: categories });
  });

  it('busca el texto escapado y sin distinguir mayúsculas', () => {
    const match = buildListMatch({ range, categories: [], q: 'a.b (1)' }, { userName: 'alice' });

    expect(match.$and).toEqual([
      { $or: [{ description: { $regex: 'a\\.b \\(1\\)', $options: 'i' } }] },
    ]);
  });

  it('permite cambiar los campos de fecha, categoría y búsqueda', () => {
    const categories = [new Types.ObjectId()];

    const match = buildListMatch(
      { range, categories, q: 'x' },
      {
        userName: 'alice',
        dateField: 'date',
        categoryField: 'categoryId',
        searchFields: ['name', 'notes'],
      },
    );

    expect(match).toMatchObject({
      date: { $gte: range.from, $lt: range.toExclusive },
      categoryId: { $in: categories },
      $and: [
        {
          $or: [
            { name: { $regex: 'x', $options: 'i' } },
            { notes: { $regex: 'x', $options: 'i' } },
          ],
        },
      ],
    });
  });

  it('combina las condiciones propias con $and sin pisar la búsqueda', () => {
    const projectCondition = { $or: [{ projectId: { $exists: false } }, { projectId: null }] };

    const match = buildListMatch(
      { range, categories: [], q: 'x' },
      { userName: 'alice', extraConditions: [projectCondition] },
    );

    expect(match.$and).toEqual([
      { $or: [{ description: { $regex: 'x', $options: 'i' } }] },
      projectCondition,
    ]);
  });
});

describe('escapeRegex', () => {
  it('escapa todos los caracteres especiales', () => {
    expect(escapeRegex('.*+?^${}()|[]\\')).toBe('\\.\\*\\+\\?\\^\\$\\{\\}\\(\\)\\|\\[\\]\\\\');
  });
});
