import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { Types } from 'mongoose';
import app from '../src/app';
import { SavingProjectModel } from '../src/savingProject/savingProjectModel';
import { OTHER_USER, USER, authCookie, createSavingProject } from './helpers';

const findProject = (id: Types.ObjectId) => SavingProjectModel.findById(id).lean();

const STATUS_MESSAGE =
  'El estado debe ser "active" (activo), "completed" (completado) o "paused" (pausado)';

describe('POST /api/saving-projects', () => {
  it('crea el proyecto con el usuario de la sesión e ignora _id y auditable', async () => {
    const otherId = new Types.ObjectId().toString();

    const res = await request(app)
      .post('/api/saving-projects')
      .set('Cookie', authCookie(USER))
      .send({
        _id: otherId,
        name: 'Coche',
        amount: 100,
        goal: 5000,
        status: 'active',
        auditable: { createdBy: OTHER_USER, updatedBy: OTHER_USER },
        'auditable.createdBy': OTHER_USER,
        'auditable.updatedBy': OTHER_USER,
      });

    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ name: 'Coche', amount: 100, goal: 5000, status: 'active' });
    expect(res.body._id).not.toBe(otherId);
    expect(await SavingProjectModel.findOne().lean()).toMatchObject({
      auditable: { createdBy: USER, updatedBy: USER },
    });
  });

  it('acepta un objetivo vacío (null) y no lo guarda', async () => {
    const res = await request(app)
      .post('/api/saving-projects')
      .set('Cookie', authCookie(USER))
      .send({ name: 'Coche', amount: 0, goal: null, status: 'active' });

    expect(res.status).toBe(201);
    expect(await SavingProjectModel.findOne().lean()).not.toHaveProperty('goal');
  });

  it.each([
    [{}, `El nombre es obligatorio. El saldo es obligatorio. ${STATUS_MESSAGE}`],
    [{ name: '', amount: 10, status: 'active' }, 'El nombre es obligatorio'],
    [{ name: 'Coche', amount: '100', status: 'active' }, 'El saldo debe ser un número'],
    [
      { name: 'Coche', amount: 10, goal: 'mucho', status: 'active' },
      'El objetivo debe ser un número',
    ],
    [
      { name: 'Coche', amount: 10, goal: -5, status: 'active' },
      'El objetivo no puede ser negativo',
    ],
    [{ name: 'Coche', amount: 10, status: 'cerrado' }, STATUS_MESSAGE],
  ])('responde 400 con %j y no guarda nada', async (body, message) => {
    const res = await request(app)
      .post('/api/saving-projects')
      .set('Cookie', authCookie(USER))
      .send(body);

    expect(res.status).toBe(400);
    expect(res.body).toEqual({ message });
    expect(await SavingProjectModel.countDocuments()).toBe(0);
  });
});

describe('PUT /api/saving-projects/:id', () => {
  it('ignora el auditable y el _id que envía el cliente', async () => {
    const project = await createSavingProject(1000);

    const res = await request(app)
      .put(`/api/saving-projects/${project._id}`)
      .set('Cookie', authCookie(USER))
      .send({
        _id: new Types.ObjectId().toString(),
        name: 'Coche',
        auditable: {
          createdBy: OTHER_USER,
          updatedBy: OTHER_USER,
          createdAt: new Date(0),
          updatedAt: new Date(0),
        },
        'auditable.createdBy': OTHER_USER,
      });

    expect(res.status).toBe(200);
    const saved = await findProject(project._id);
    expect(saved?.name).toBe('Coche');
    expect(saved?.auditable).toMatchObject({
      createdBy: USER,
      updatedBy: USER,
      createdAt: project.auditable.createdAt,
    });
  });

  it('quita el objetivo si se envía vacío (null)', async () => {
    const project = await createSavingProject(1000);
    await SavingProjectModel.updateOne({ _id: project._id }, { goal: 3000 });

    const res = await request(app)
      .put(`/api/saving-projects/${project._id}`)
      .set('Cookie', authCookie(USER))
      .send({ goal: null });

    expect(res.status).toBe(200);
    expect((await findProject(project._id))?.goal).toBeNull();
  });

  it.each([
    [{ amount: 'mil' }, 'El saldo debe ser un número'],
    [{ status: 'cerrado' }, STATUS_MESSAGE],
    [{ name: '   ' }, 'El nombre es obligatorio'],
  ])('responde 400 con %j y no cambia nada', async (body, message) => {
    const project = await createSavingProject(1000);
    const before = await findProject(project._id);

    const res = await request(app)
      .put(`/api/saving-projects/${project._id}`)
      .set('Cookie', authCookie(USER))
      .send(body);

    expect(res.status).toBe(400);
    expect(res.body).toEqual({ message });
    expect(await findProject(project._id)).toEqual(before);
  });
});

describe('id mal formado en /api/saving-projects/:id', () => {
  it.each([
    ['get', '/api/saving-projects/123'],
    ['put', '/api/saving-projects/123'],
    ['delete', '/api/saving-projects/123'],
    ['get', '/api/saving-projects/123/entries'],
  ] as const)('%s %s responde 400', async (method, url) => {
    const res = await request(app)[method](url).set('Cookie', authCookie(USER)).send({});

    expect(res.status).toBe(400);
    expect(res.body).toEqual({ message: 'El id no es válido' });
  });
});
