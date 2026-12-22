import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { Types } from 'mongoose';
import app from '../src/app';
import { CategoryModel } from '../src/category/categoryModel';
import { OTHER_USER, USER, authCookie, createCategory } from './helpers';

const findCategory = (id: Types.ObjectId) => CategoryModel.findById(id).lean();

describe('POST /api/categories', () => {
  it('crea la categoría con el usuario de la sesión e ignora _id y auditable', async () => {
    const otherId = new Types.ObjectId().toString();

    const res = await request(app)
      .post('/api/categories')
      .set('Cookie', authCookie(USER))
      .send({
        _id: otherId,
        name: '  Comida ',
        type: 'expense',
        isEnabled: true,
        auditable: { createdBy: OTHER_USER.name, updatedBy: OTHER_USER.name },
        'auditable.createdBy': OTHER_USER.name,
        'auditable.updatedBy': OTHER_USER.name,
      });

    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ name: 'Comida', type: 'expense', isEnabled: true });
    expect(res.body._id).not.toBe(otherId);
    expect(res.body.auditable).toMatchObject({ createdBy: USER.name, updatedBy: USER.name });
    expect(await CategoryModel.findOne().lean()).toMatchObject({
      auditable: { createdBy: USER.name, updatedBy: USER.name },
    });
  });

  it.each([
    [{}, 'El nombre es obligatorio'],
    [{ name: '   ' }, 'El nombre es obligatorio'],
    [{ name: 42 }, 'El nombre debe ser un texto'],
    [{ name: 'Comida', type: 'otro' }, 'El tipo debe ser "income" (ingreso) o "expense" (gasto)'],
    [{ name: 'Comida', isEnabled: 'sí' }, '"Activa" debe ser verdadero o falso'],
    [{ name: 'Comida', isCalculable: 1 }, '"Incluir en los cálculos" debe ser verdadero o falso'],
  ])('responde 400 con %j y no guarda nada', async (body, message) => {
    const res = await request(app)
      .post('/api/categories')
      .set('Cookie', authCookie(USER))
      .send(body);

    expect(res.status).toBe(400);
    expect(res.body).toEqual({ message });
    expect(await CategoryModel.countDocuments()).toBe(0);
  });

  it('responde 401 sin sesión antes de validar el cuerpo', async () => {
    const res = await request(app).post('/api/categories').send({});

    expect(res.status).toBe(401);
  });
});

describe('PUT /api/categories/:id', () => {
  it('ignora el auditable y el _id que envía el cliente', async () => {
    const category = await createCategory('Comida');

    const res = await request(app)
      .put(`/api/categories/${category._id}`)
      .set('Cookie', authCookie(USER))
      .send({
        _id: new Types.ObjectId().toString(),
        name: 'Supermercado',
        auditable: {
          createdBy: OTHER_USER.name,
          updatedBy: OTHER_USER.name,
          createdAt: new Date(0),
          updatedAt: new Date(0),
        },
        'auditable.createdBy': OTHER_USER.name,
      });

    expect(res.status).toBe(200);
    const saved = await findCategory(category._id);
    expect(saved?.name).toBe('Supermercado');
    expect(saved?.auditable).toMatchObject({
      createdBy: USER.name,
      updatedBy: USER.name,
      createdAt: category.auditable.createdAt,
    });
  });

  it('solo cambia los campos enviados', async () => {
    const category = await createCategory('Comida');

    const res = await request(app)
      .put(`/api/categories/${category._id}`)
      .set('Cookie', authCookie(USER))
      .send({ isEnabled: false });

    expect(res.status).toBe(200);
    expect(await findCategory(category._id)).toMatchObject({ name: 'Comida', isEnabled: false });
  });

  it.each([
    [{ name: '' }, 'El nombre es obligatorio'],
    [{ isEnabled: 'no' }, '"Activa" debe ser verdadero o falso'],
    [{ type: 'ahorro' }, 'El tipo debe ser "income" (ingreso) o "expense" (gasto)'],
  ])('responde 400 con %j y no cambia nada', async (body, message) => {
    const category = await createCategory('Comida');
    const before = await findCategory(category._id);

    const res = await request(app)
      .put(`/api/categories/${category._id}`)
      .set('Cookie', authCookie(USER))
      .send(body);

    expect(res.status).toBe(400);
    expect(res.body).toEqual({ message });
    expect(await findCategory(category._id)).toEqual(before);
  });
});

describe('id mal formado en /api/categories/:id', () => {
  it.each(['get', 'put', 'delete'] as const)('%s responde 400', async (method) => {
    const res = await request(app)
      [method]('/api/categories/no-es-un-id')
      .set('Cookie', authCookie(USER))
      .send({ name: 'Comida' });

    expect(res.status).toBe(400);
    expect(res.body).toEqual({ message: 'El id no es válido' });
  });
});
