import { beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import app from '../src/app';
import { CategoryBudgetModel } from '../src/categoryBudget/categoryBudgetModel';
import { Types } from 'mongoose';
import { OTHER_USER, authCookie, createCategory } from './helpers';

beforeAll(() => CategoryBudgetModel.init());

const post = (body: object) =>
  request(app).post('/api/categoryBudgets').set('Cookie', authCookie()).send(body);

describe('POST /api/categoryBudgets', () => {
  it('responde 409 en español si ya hay un presupuesto para esa categoría y mes', async () => {
    const categoryId = (await createCategory())._id.toString();
    const budget = { categoryId, month: 3, year: 2026, budgetAmount: 100 };
    expect((await post(budget)).status).toBe(201);

    const res = await post({ ...budget, budgetAmount: 250 });

    expect(res.status).toBe(409);
    expect(res.body).toEqual({
      message: 'Ya existe un presupuesto para esta categoría en ese mes',
    });
    expect(await CategoryBudgetModel.countDocuments()).toBe(1);
  });
});

/** Crea por la API un presupuesto de enero de 2026 y devuelve su id. */
const createBudget = async (userName?: string) => {
  const categoryId = (await createCategory('Comida', userName))._id.toString();
  const res = await request(app)
    .post('/api/categoryBudgets')
    .set('Cookie', authCookie(userName))
    .send({ categoryId, month: 1, year: 2026, budgetAmount: 100 });
  return { categoryId, id: res.body._id as string };
};

const forbidden = { message: 'No tienes permiso para acceder a este presupuesto' };
const notFound = { message: 'El presupuesto no existe' };

describe('PUT /api/categoryBudgets/:id', () => {
  const put = (id: string, body: object) =>
    request(app).put(`/api/categoryBudgets/${id}`).set('Cookie', authCookie()).send(body);

  it('actualiza el presupuesto propio y lo devuelve', async () => {
    const { id } = await createBudget();

    const res = await put(id, { budgetAmount: 250, month: 2 });

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ _id: id, budgetAmount: 250, month: 2, year: 2026 });
  });

  it('responde 409 si choca con otro presupuesto de la misma categoría y mes', async () => {
    const { categoryId } = await createBudget();
    const february = await post({ categoryId, month: 2, year: 2026, budgetAmount: 100 });

    const res = await put(february.body._id, { month: 1 });

    expect(res.status).toBe(409);
    expect(res.body).toEqual({
      message: 'Ya existe un presupuesto para esta categoría en ese mes',
    });
  });

  it('responde 403 si es de otro usuario', async () => {
    const { id } = await createBudget(OTHER_USER);

    const res = await put(id, { budgetAmount: 1 });

    expect(res.status).toBe(403);
    expect(res.body).toEqual(forbidden);
  });

  it('responde 404 si no existe', async () => {
    const res = await put(new Types.ObjectId().toString(), { budgetAmount: 1 });

    expect(res.status).toBe(404);
    expect(res.body).toEqual(notFound);
  });

  it('responde 401 sin sesión', async () => {
    const res = await request(app).put(`/api/categoryBudgets/${new Types.ObjectId()}`).send({});

    expect(res.status).toBe(401);
  });
});

describe('DELETE /api/categoryBudgets/:id', () => {
  const del = (id: string) =>
    request(app).delete(`/api/categoryBudgets/${id}`).set('Cookie', authCookie());

  it('borra el presupuesto propio y responde 204', async () => {
    const { id } = await createBudget();

    const res = await del(id);

    expect(res.status).toBe(204);
    expect(await CategoryBudgetModel.countDocuments()).toBe(0);
  });

  it('responde 403 si es de otro usuario y no lo borra', async () => {
    const { id } = await createBudget(OTHER_USER);

    const res = await del(id);

    expect(res.status).toBe(403);
    expect(res.body).toEqual(forbidden);
    expect(await CategoryBudgetModel.countDocuments()).toBe(1);
  });

  it('responde 404 si no existe', async () => {
    const res = await del(new Types.ObjectId().toString());

    expect(res.status).toBe(404);
    expect(res.body).toEqual(notFound);
  });

  it('responde 401 sin sesión', async () => {
    const res = await request(app).delete(`/api/categoryBudgets/${new Types.ObjectId()}`);

    expect(res.status).toBe(401);
  });
});
