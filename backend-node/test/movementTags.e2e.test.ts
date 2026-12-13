import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { Types } from 'mongoose';
import app from '../src/app';
import { ExpenseModel } from '../src/expense/expenseModel';
import { IncomeModel } from '../src/income/incomeModel';
import {
  OTHER_USER,
  USER,
  authCookie,
  createCategory,
  createExpenseDoc,
  createIncomeDoc,
  createTag,
} from './helpers';

const cookie = () => authCookie(USER);

// Gastos e ingresos tratan los tags igual: los mismos casos para los dos
describe.each([
  {
    path: '/api/expenses',
    createDoc: createExpenseDoc,
    savedTags: async () => (await ExpenseModel.find().lean()).map((e) => e.tagIds?.map(String)),
    removeTagIds: () => ExpenseModel.collection.updateMany({}, { $unset: { tagIds: '' } }),
  },
  {
    path: '/api/incomes',
    createDoc: createIncomeDoc,
    savedTags: async () => (await IncomeModel.find().lean()).map((i) => i.tagIds?.map(String)),
    removeTagIds: () => IncomeModel.collection.updateMany({}, { $unset: { tagIds: '' } }),
  },
])('tags en $path', ({ path, createDoc, savedTags, removeTagIds }) => {
  const list = (query = '') => request(app).get(`${path}${query}`).set('Cookie', cookie());
  const amounts = (res: { body: { data: { amount: number }[] } }) =>
    res.body.data.map((row) => row.amount).sort((a, b) => a - b);

  it('crea el movimiento con sus tags, sin repetidos', async () => {
    const category = await createCategory();
    const [a, b] = [String((await createTag('A'))._id), String((await createTag('B'))._id)];

    const res = await request(app)
      .post(path)
      .set('Cookie', cookie())
      .send({ amount: 10, category: category._id, tagIds: [a, b, a] });

    expect(res.status).toBe(201);
    expect(await savedTags()).toEqual([[a, b]]);
  });

  it('los tags son opcionales', async () => {
    const category = await createCategory();

    const res = await request(app)
      .post(path)
      .set('Cookie', cookie())
      .send({ amount: 10, category: category._id });

    expect(res.status).toBe(201);
    expect(await savedTags()).toEqual([[]]);
  });

  it('el alta en bloque guarda los tags de cada movimiento', async () => {
    const category = await createCategory();
    const tag = String((await createTag())._id);

    const res = await request(app)
      .post(`${path}/create-many`)
      .set('Cookie', cookie())
      .send([
        { amount: 10, category: category._id, tagIds: [tag] },
        { amount: 20, category: category._id },
      ]);

    expect(res.status).toBe(201);
    expect(await savedTags()).toEqual([[tag], []]);
  });

  it('al editar cambia los tags, los conserva si no se envían y `[]` los quita', async () => {
    const category = await createCategory();
    const [a, b] = [await createTag('A'), await createTag('B')];
    const doc = await createDoc({ amount: 10, category: category._id, tagIds: [a._id] });
    const put = (body: object) =>
      request(app).put(`${path}/${doc._id}`).set('Cookie', cookie()).send(body);

    expect((await put({ tagIds: [b._id] })).status).toBe(200);
    expect(await savedTags()).toEqual([[String(b._id)]]);

    expect((await put({ amount: 15 })).status).toBe(200);
    expect(await savedTags()).toEqual([[String(b._id)]]);

    expect((await put({ tagIds: [] })).status).toBe(200);
    expect(await savedTags()).toEqual([[]]);
  });

  it('rechaza un tag inexistente o de otro usuario y no guarda nada', async () => {
    const category = await createCategory();
    const own = await createTag('Propio');
    const foreign = await createTag('Ajeno', OTHER_USER);
    const doc = await createDoc({ amount: 10, category: category._id, tagIds: [own._id] });

    for (const bad of [foreign._id, new Types.ObjectId()]) {
      const body = { amount: 20, category: category._id, tagIds: [own._id, bad] };
      const responses = [
        await request(app).post(path).set('Cookie', cookie()).send(body),
        await request(app).post(`${path}/create-many`).set('Cookie', cookie()).send([body]),
        await request(app).put(`${path}/${doc._id}`).set('Cookie', cookie()).send(body),
      ];
      for (const res of responses) {
        expect(res.status).toBe(400);
        expect(res.body).toEqual({ message: 'El tag no existe' });
      }
    }
    expect(await savedTags()).toEqual([[String(own._id)]]);
    expect(amounts(await list())).toEqual([10]);
  });

  it.each([
    ['texto', 'Los tags deben ser una lista'],
    [['no-es-un-id'], 'El tag no es válido'],
  ])('responde 400 con tagIds = %j', async (tagIds, message) => {
    const category = await createCategory();

    const res = await request(app)
      .post(path)
      .set('Cookie', cookie())
      .send({ amount: 10, category: category._id, tagIds });

    expect(res.status).toBe(400);
    expect(res.body).toEqual({ message });
  });

  it('el listado devuelve los tags con nombre y color, por orden alfabético', async () => {
    const category = await createCategory();
    const [oporto, hotel] = [await createTag('Oporto'), await createTag('Hotel')];
    await createDoc({ amount: 10, category: category._id, tagIds: [oporto._id, hotel._id] });

    const [row] = (await list()).body.data;

    expect(row.tags).toEqual([
      { _id: String(hotel._id), name: 'Hotel', color: 'blue' },
      { _id: String(oporto._id), name: 'Oporto', color: 'blue' },
    ]);
    expect(row).not.toHaveProperty('tagIds');
  });

  it('un movimiento anterior a los tags se lista sin tags', async () => {
    const category = await createCategory();
    await createDoc({ amount: 10, category: category._id });
    await removeTagIds();

    expect((await list()).body.data[0].tags).toEqual([]);
  });

  it('filtra por uno o varios tags (cualquiera de ellos) y ajusta los totales', async () => {
    const category = (await createCategory())._id;
    const [a, b] = [await createTag('A'), await createTag('B')];
    await createDoc({ amount: 1, category, tagIds: [a._id] });
    await createDoc({ amount: 2, category, tagIds: [b._id] });
    await createDoc({ amount: 4, category, tagIds: [a._id, b._id] });
    await createDoc({ amount: 8, category });

    const one = await list(`?tag=${a._id}`);
    expect(amounts(one)).toEqual([1, 4]);
    expect(one.body.summary).toMatchObject({ periodTotal: 15, filteredTotal: 5 });

    const both = await list(`?tag=${a._id}&tag=${b._id}`);
    expect(amounts(both)).toEqual([1, 2, 4]);
    expect(both.body.meta.total).toBe(3);

    expect(amounts(await list())).toEqual([1, 2, 4, 8]);
  });

  it('combina el tag con la categoría y la búsqueda', async () => {
    const [travel, food] = [(await createCategory('Viajes'))._id, (await createCategory())._id];
    const tagIds = [(await createTag())._id];
    await createDoc({ amount: 1, category: travel, tagIds, description: 'Hotel' });
    await createDoc({ amount: 2, category: travel, tagIds, description: 'Cena' });
    await createDoc({ amount: 4, category: food, tagIds, description: 'Hotel' });

    const res = await list(`?tag=${tagIds[0]}&category=${travel}&q=hotel`);

    expect(amounts(res)).toEqual([1]);
  });

  it('responde 400 si el tag del filtro no es un id', async () => {
    const res = await list('?tag=oporto');

    expect(res.status).toBe(400);
    expect(res.body).toEqual({ message: 'El tag "oporto" no es un identificador válido' });
  });
});
