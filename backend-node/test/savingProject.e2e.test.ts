import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { Types } from 'mongoose';
import app from '../src/app';
import { SavingProjectModel } from '../src/savingProject/savingProjectModel';
import { OTHER_USER, USER, authCookie, createSavingProject } from './helpers';

const findProject = (id: Types.ObjectId) => SavingProjectModel.findById(id).lean();

const STATUS_MESSAGE =
  'El estado debe ser "active" (activo), "completed" (completado) o "paused" (pausado)';
const KIND_MESSAGE = 'El tipo debe ser "saving" (ahorro) o "provision" (fondo para gastos)';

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
        auditable: { createdBy: OTHER_USER.name, updatedBy: OTHER_USER.name },
        'auditable.createdBy': OTHER_USER.name,
        'auditable.updatedBy': OTHER_USER.name,
      });

    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ name: 'Coche', amount: 100, goal: 5000, status: 'active' });
    expect(res.body._id).not.toBe(otherId);
    expect(await SavingProjectModel.findOne().lean()).toMatchObject({
      auditable: { createdBy: USER.name, updatedBy: USER.name },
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

  it('crea el proyecto como ahorro (saving) si no se indica el tipo', async () => {
    const res = await request(app)
      .post('/api/saving-projects')
      .set('Cookie', authCookie(USER))
      .send({ name: 'Viaje', amount: 0, status: 'active' });

    expect(res.status).toBe(201);
    expect(res.body.kind).toBe('saving');
    expect((await SavingProjectModel.findOne().lean())?.kind).toBe('saving');
  });

  it('crea un fondo para gastos (provision)', async () => {
    const res = await request(app)
      .post('/api/saving-projects')
      .set('Cookie', authCookie(USER))
      .send({ name: 'Fijos piso', amount: 0, status: 'active', kind: 'provision' });

    expect(res.status).toBe(201);
    expect((await SavingProjectModel.findOne().lean())?.kind).toBe('provision');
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
    [{ name: 'Coche', amount: 10, status: 'active', kind: 'gasto' }, KIND_MESSAGE],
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
          createdBy: OTHER_USER.name,
          updatedBy: OTHER_USER.name,
          createdAt: new Date(0),
          updatedAt: new Date(0),
        },
        'auditable.createdBy': OTHER_USER.name,
      });

    expect(res.status).toBe(200);
    const saved = await findProject(project._id);
    expect(saved?.name).toBe('Coche');
    expect(saved?.auditable).toMatchObject({
      createdBy: USER.name,
      updatedBy: USER.name,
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

  it('cambia el tipo del proyecto', async () => {
    const project = await createSavingProject(1000);

    const res = await request(app)
      .put(`/api/saving-projects/${project._id}`)
      .set('Cookie', authCookie(USER))
      .send({ kind: 'provision' });

    expect(res.status).toBe(200);
    expect((await findProject(project._id))?.kind).toBe('provision');
  });

  it.each([
    [{ amount: 'mil' }, 'El saldo debe ser un número'],
    [{ status: 'cerrado' }, STATUS_MESSAGE],
    [{ name: '   ' }, 'El nombre es obligatorio'],
    [{ kind: 'gasto' }, KIND_MESSAGE],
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

describe('proyectos creados antes del campo kind', () => {
  // Se insertan sin pasar por mongoose para que no se aplique el valor por defecto
  const insertLegacyProject = async () => {
    const { insertedId } = await SavingProjectModel.collection.insertOne({
      userId: USER._id,
      name: 'Antiguo',
      amount: 500,
      status: 'active',
      auditable: {
        createdAt: new Date(),
        updatedAt: new Date(),
        createdBy: USER.name,
        updatedBy: USER.name,
      },
    });
    return insertedId;
  };

  it('se listan sin error aunque no tengan tipo', async () => {
    await insertLegacyProject();

    const res = await request(app).get('/api/saving-projects').set('Cookie', authCookie(USER));

    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(1);
    expect(res.body[0]).toMatchObject({ name: 'Antiguo', amount: 500 });
  });

  it('se guardan como ahorro (saving) al editarlos sin indicar el tipo', async () => {
    const id = await insertLegacyProject();

    const res = await request(app)
      .put(`/api/saving-projects/${id}`)
      .set('Cookie', authCookie(USER))
      .send({ name: 'Renombrado' });

    expect(res.status).toBe(200);
    expect((await SavingProjectModel.findById(id).lean())?.kind).toBe('saving');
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
