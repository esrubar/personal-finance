import { beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import app from '../src/app';
import { CategoryBudgetModel } from '../src/categoryBudget/categoryBudgetModel';
import { Types } from 'mongoose';
import { OTHER_USER, USER, authCookie, createCategory } from './helpers';
import { CurrentUser } from '../src/user/user';

beforeAll(() => CategoryBudgetModel.init());

const post = (body: object) =>
  request(app).post('/api/category-budgets').set('Cookie', authCookie()).send(body);

describe('POST /api/category-budgets', () => {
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
const createBudget = async (user?: CurrentUser) => {
  const categoryId = (await createCategory('Comida', user))._id.toString();
  const res = await request(app)
    .post('/api/category-budgets')
    .set('Cookie', authCookie(user))
    .send({ categoryId, month: 1, year: 2026, budgetAmount: 100 });
  return { categoryId, id: res.body._id as string };
};

const forbidden = { message: 'No tienes permiso para acceder a este presupuesto' };
const notFound = { message: 'El presupuesto no existe' };

describe('PUT /api/category-budgets/:id', () => {
  const put = (id: string, body: object) =>
    request(app).put(`/api/category-budgets/${id}`).set('Cookie', authCookie()).send(body);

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
    const res = await request(app).put(`/api/category-budgets/${new Types.ObjectId()}`).send({});

    expect(res.status).toBe(401);
  });
});

describe('DELETE /api/category-budgets/:id', () => {
  const del = (id: string) =>
    request(app).delete(`/api/category-budgets/${id}`).set('Cookie', authCookie());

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
    const res = await request(app).delete(`/api/category-budgets/${new Types.ObjectId()}`);

    expect(res.status).toBe(401);
  });
});

describe('validación del cuerpo en /api/category-budgets', () => {
  const valid = async () => ({
    categoryId: (await createCategory())._id.toString(),
    month: 1,
    year: 2026,
    budgetAmount: 100,
  });

  it('POST ignora _id, auditable y otros campos', async () => {
    const _id = new Types.ObjectId().toString();

    const res = await post({
      ...(await valid()),
      _id,
      extra: 'x',
      auditable: { createdBy: OTHER_USER.name, updatedBy: OTHER_USER.name },
      'auditable.createdBy': OTHER_USER.name,
    });

    expect(res.status).toBe(201);
    expect(res.body._id).not.toBe(_id);
    const saved = await CategoryBudgetModel.findOne().lean();
    expect(saved).not.toHaveProperty('extra');
    expect(saved?.auditable).toMatchObject({ createdBy: USER.name, updatedBy: USER.name });
  });

  it.each([
    [{ categoryId: undefined }, 'La categoría es obligatoria'],
    [{ categoryId: 'no-es-un-id' }, 'La categoría no es válida'],
    [{ categoryId: { $ne: null } }, 'La categoría no es válida'],
    [{ budgetAmount: '100' }, 'El importe debe ser un número'],
    [{ budgetAmount: -1 }, 'El importe no puede ser negativo'],
    [{ month: 13 }, 'El mes debe estar entre 1 y 12'],
    [{ month: 1.5 }, 'El mes debe estar entre 1 y 12'],
    [{ month: 'enero' }, 'El mes debe ser un número'],
    [{ year: 1999 }, 'El año debe estar entre 2000 y 2100'],
    [{ year: undefined }, 'El año es obligatorio'],
  ])('POST responde 400 con %j y no guarda nada', async (change, message) => {
    const res = await post({ ...(await valid()), ...change });

    expect(res.status).toBe(400);
    expect(res.body).toEqual({ message });
    expect(await CategoryBudgetModel.countDocuments()).toBe(0);
  });

  it('PUT solo cambia los campos enviados e ignora _id, auditable y otros', async () => {
    const { categoryId, id } = await createBudget();

    const res = await request(app)
      .put(`/api/category-budgets/${id}`)
      .set('Cookie', authCookie())
      .send({
        budgetAmount: 150,
        _id: new Types.ObjectId().toString(),
        auditable: { createdBy: OTHER_USER.name },
        extra: 'x',
      });

    expect(res.status).toBe(200);
    const saved = await CategoryBudgetModel.findById(id).lean();
    expect(saved).toMatchObject({ categoryId, month: 1, year: 2026, budgetAmount: 150 });
    expect(saved?.auditable.createdBy).toBe(USER.name);
    expect(saved).not.toHaveProperty('extra');
  });

  it.each([
    [{ budgetAmount: 'mucho' }, 'El importe debe ser un número'],
    [{ month: 0 }, 'El mes debe estar entre 1 y 12'],
    [{ categoryId: '123' }, 'La categoría no es válida'],
  ])('PUT responde 400 con %j y no cambia nada', async (body, message) => {
    const { id } = await createBudget();
    const before = await CategoryBudgetModel.findById(id).lean();

    const res = await request(app)
      .put(`/api/category-budgets/${id}`)
      .set('Cookie', authCookie())
      .send(body);

    expect(res.status).toBe(400);
    expect(res.body).toEqual({ message });
    expect(await CategoryBudgetModel.findById(id).lean()).toEqual(before);
  });

  it.each(['put', 'delete'] as const)('%s con un id mal formado responde 400', async (method) => {
    const res = await request(app)
      [method]('/api/category-budgets/abc')
      .set('Cookie', authCookie())
      .send({ budgetAmount: 1 });

    expect(res.status).toBe(400);
    expect(res.body).toEqual({ message: 'El id no es válido' });
  });
});
