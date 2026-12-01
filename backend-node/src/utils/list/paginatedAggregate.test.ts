import { beforeEach, describe, expect, it } from 'vitest';
import { Types } from 'mongoose';
import { ExpenseModel } from '../../expense/expenseModel';
import { createCategory, createExpenseDoc, OTHER_USER, USER } from '../../../test/helpers';
import { buildListMatch } from './listMatch';
import { parseListQuery } from './listQuery';
import { paginatedAggregate } from './paginatedAggregate';

const feb = (day: number) => new Date(2026, 1, day, 12);

describe('paginatedAggregate', () => {
  let comida: Types.ObjectId;
  let ocio: Types.ObjectId;

  beforeEach(async () => {
    comida = (await createCategory('Comida'))._id as Types.ObjectId;
    ocio = (await createCategory('Ocio'))._id as Types.ObjectId;
  });

  const run = (raw: Record<string, unknown>) => {
    const query = parseListQuery({ from: '2026-02-01', ...raw });
    return paginatedAggregate<{ amount: number; description: string }, 'totalAmount'>(
      ExpenseModel,
      {
        match: buildListMatch(query, { userName: USER }),
        sort: { transactionDate: -1 },
        summary: { totalAmount: { $sum: '$amount' } },
        page: query.page,
        limit: query.limit,
        skip: query.skip,
      },
    );
  };

  it('devuelve la página ordenada, el total y el resumen de todos los filtrados', async () => {
    for (let day = 1; day <= 5; day++) {
      await createExpenseDoc({
        amount: day * 10,
        category: comida,
        transactionDate: feb(day),
        description: `Gasto ${day}`,
      });
    }

    const result = await run({ page: '2', limit: '2' });

    expect(result.data.map((e) => e.description)).toEqual(['Gasto 3', 'Gasto 2']);
    expect(result.meta).toEqual({ page: 2, limit: 2, total: 5, totalPages: 3 });
    expect(result.summary).toEqual({ totalAmount: 150 });
  });

  it('aplica usuario, rango, categorías y búsqueda', async () => {
    await createExpenseDoc({
      amount: 10,
      category: comida,
      transactionDate: feb(10),
      description: 'Mercadona',
    });
    await createExpenseDoc({
      amount: 20,
      category: ocio,
      transactionDate: feb(10),
      description: 'Cine',
    });
    await createExpenseDoc({
      amount: 30,
      category: comida,
      transactionDate: new Date(2026, 2, 1, 0, 0), // 1 de marzo: fuera del rango
      description: 'Mercadona marzo',
    });
    await createExpenseDoc({
      amount: 40,
      category: comida,
      transactionDate: feb(10),
      description: 'Mercadona de otro usuario',
      userName: OTHER_USER,
    });

    const byCategory = await run({ category: comida.toString() });
    expect(byCategory.data.map((e) => e.description)).toEqual(['Mercadona']);

    const bySearch = await run({ q: 'CINE' });
    expect(bySearch.data.map((e) => e.description)).toEqual(['Cine']);
    expect(bySearch.summary).toEqual({ totalAmount: 20 });
  });

  it('incluye el último día del rango y excluye el siguiente', async () => {
    await createExpenseDoc({
      amount: 10,
      category: comida,
      transactionDate: new Date(2026, 1, 28, 23, 59, 59, 999),
      description: 'Último instante de febrero',
    });

    const result = await run({});

    expect(result.data).toHaveLength(1);
  });

  it('sin resultados: lista vacía y resumen a 0', async () => {
    const result = await run({});

    expect(result).toEqual({
      data: [],
      meta: { page: 1, limit: 10, total: 0, totalPages: 0 },
      summary: { totalAmount: 0 },
    });
  });

  it('aplica prePipeline a datos y resumen, y dataPipeline solo a la página', async () => {
    await createExpenseDoc({ amount: 10, category: comida, transactionDate: feb(1) });
    await createExpenseDoc({ amount: 20, category: ocio, transactionDate: feb(2) });
    const query = parseListQuery({ from: '2026-02-01' });

    const result = await paginatedAggregate<{ doubled: number; categoryName: string }, 'total'>(
      ExpenseModel,
      {
        match: buildListMatch(query, { userName: USER }),
        prePipeline: [{ $addFields: { doubled: { $multiply: ['$amount', 2] } } }],
        dataPipeline: [
          {
            $lookup: {
              from: 'categories',
              localField: 'category',
              foreignField: '_id',
              as: 'cat',
            },
          },
          { $addFields: { categoryName: { $first: '$cat.name' } } },
        ],
        sort: { transactionDate: -1 },
        summary: { total: { $sum: '$doubled' } },
        page: 1,
        limit: 10,
        skip: 0,
      },
    );

    expect(result.data.map((e) => [e.doubled, e.categoryName])).toEqual([
      [40, 'Ocio'],
      [20, 'Comida'],
    ]);
    expect(result.summary).toEqual({ total: 60 });
  });

  it('sin resumen definido devuelve summary vacío', async () => {
    const query = parseListQuery({});

    const result = await paginatedAggregate(ExpenseModel, {
      match: buildListMatch(query, { userName: USER }),
      sort: { transactionDate: -1 },
      page: 1,
      limit: 10,
      skip: 0,
    });

    expect(result.summary).toEqual({});
  });
});
