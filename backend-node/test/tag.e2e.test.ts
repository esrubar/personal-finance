import { beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { Types } from 'mongoose';
import app from '../src/app';
import { TagModel } from '../src/tag/tagModel';
import {
  OTHER_USER,
  USER,
  authCookie,
  createCategory,
  createExpenseDoc,
  createIncomeDoc,
  createTag,
  testUser,
} from './helpers';

// El índice único tiene que existir antes de probar los nombres repetidos
beforeAll(() => TagModel.init());

const findTag = (id: Types.ObjectId) => TagModel.findById(id).lean();

const send = (method: 'post' | 'put', path: string, body: object, user = USER) =>
  request(app)[method](`/api/tags${path}`).set('Cookie', authCookie(user)).send(body);

describe('POST /api/tags', () => {
  it('crea el tag solo con el nombre e ignora _id y auditable', async () => {
    const otherId = new Types.ObjectId().toString();

    const res = await send('post', '', {
      _id: otherId,
      name: '  Boda Lucía ',
      auditable: { createdBy: OTHER_USER.name, updatedBy: OTHER_USER.name },
    });

    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ name: 'Boda Lucía', color: 'blue', isEnabled: true });
    expect(res.body._id).not.toBe(otherId);
    expect(res.body.auditable).toMatchObject({ createdBy: USER.name, updatedBy: USER.name });
    expect(res.body).not.toHaveProperty('nameKey');
  });

  it.each([
    [{}, 'El nombre es obligatorio'],
    [{ name: '   ' }, 'El nombre es obligatorio'],
    [{ name: 42 }, 'El nombre debe ser un texto'],
    [{ name: 'a'.repeat(51) }, 'El nombre no puede superar 50 caracteres'],
    [{ name: 'Oporto', color: '#fff' }, 'El color no es válido'],
    [{ name: 'Oporto', isEnabled: 'sí' }, '"Activo" debe ser verdadero o falso'],
  ])('responde 400 con %j y no guarda nada', async (body, message) => {
    const res = await send('post', '', body);

    expect(res.status).toBe(400);
    expect(res.body).toEqual({ message });
    expect(await TagModel.countDocuments()).toBe(0);
  });

  it.each(['Boda Lucía', 'boda lucia', 'BODA  LUCÍA'])(
    'responde 409 con "%s" si ya existe "Boda Lucía"',
    async (name) => {
      await createTag('Boda Lucía');

      const res = await send('post', '', { name });

      expect(res.status).toBe(409);
      expect(res.body).toEqual({ message: 'Ya existe un tag con ese nombre' });
      expect(await TagModel.countDocuments()).toBe(1);
    },
  );

  it('distingue la "ñ" de la "n"', async () => {
    await createTag('Año');

    expect((await send('post', '', { name: 'Ano' })).status).toBe(201);
  });

  it.each([OTHER_USER, testUser(USER.name.toUpperCase())])(
    'permite el mismo nombre que un tag de otro usuario ($name)',
    async (owner) => {
      await createTag('Oporto', owner);

      expect((await send('post', '', { name: 'Oporto' })).status).toBe(201);
    },
  );

  it('responde 401 sin sesión antes de validar el cuerpo', async () => {
    expect((await request(app).post('/api/tags').send({})).status).toBe(401);
  });
});

describe('GET /api/tags', () => {
  it('devuelve los tags propios por orden alfabético, también los desactivados', async () => {
    const tag = await createTag('oporto');
    await TagModel.updateOne({ _id: tag._id }, { isEnabled: false });
    await createTag('Reforma cocina');
    await createTag('Ávila');
    await createTag('Ajeno', OTHER_USER);

    const res = await request(app).get('/api/tags').set('Cookie', authCookie(USER));

    expect(res.status).toBe(200);
    expect(res.body.map((t: { name: string }) => t.name)).toEqual([
      'Ávila',
      'oporto',
      'Reforma cocina',
    ]);
    expect(res.body[0]).not.toHaveProperty('nameKey');
  });
});

describe('PUT /api/tags/:id', () => {
  it('solo cambia los campos enviados e ignora el auditable del cliente', async () => {
    const tag = await createTag('Oporto');

    const res = await send('put', `/${tag._id}`, {
      isEnabled: false,
      color: 'green',
      auditable: { createdBy: OTHER_USER.name },
    });

    expect(res.status).toBe(200);
    expect(await findTag(tag._id)).toMatchObject({
      name: 'Oporto',
      color: 'green',
      isEnabled: false,
      auditable: { createdBy: USER.name },
    });
  });

  it('al renombrar libera el nombre anterior y reserva el nuevo', async () => {
    const tag = await createTag('Oporto');

    expect((await send('put', `/${tag._id}`, { name: 'Lisboa' })).status).toBe(200);

    expect((await send('post', '', { name: 'lisboa' })).status).toBe(409);
    expect((await send('post', '', { name: 'Oporto' })).status).toBe(201);
  });

  it('permite corregir las mayúsculas de su propio nombre', async () => {
    const tag = await createTag('oporto');

    const res = await send('put', `/${tag._id}`, { name: 'Oporto' });

    expect(res.status).toBe(200);
    expect(res.body.name).toBe('Oporto');
  });

  it('responde 409 si el nombre es el de otro tag y no cambia nada', async () => {
    await createTag('Lisboa');
    const tag = await createTag('Oporto');

    const res = await send('put', `/${tag._id}`, { name: 'lisboa' });

    expect(res.status).toBe(409);
    expect((await findTag(tag._id))?.name).toBe('Oporto');
  });
});

describe('DELETE /api/tags/:id', () => {
  it('borra un tag propio', async () => {
    const tag = await createTag();

    const res = await request(app).delete(`/api/tags/${tag._id}`).set('Cookie', authCookie(USER));

    expect(res.status).toBe(204);
    expect(await findTag(tag._id)).toBeNull();
  });

  it('responde 409 y no lo borra si lo usan gastos o ingresos', async () => {
    const tag = await createTag();
    const category = (await createCategory())._id;
    await createExpenseDoc({ amount: 10, category, tagIds: [tag._id] });
    await createExpenseDoc({ amount: 20, category, tagIds: [tag._id] });
    await createIncomeDoc({ amount: 5, category, tagIds: [tag._id] });

    const res = await request(app).delete(`/api/tags/${tag._id}`).set('Cookie', authCookie(USER));

    expect(res.status).toBe(409);
    expect(res.body).toEqual({
      message: 'El tag tiene 2 gastos y 1 ingreso; desactívalo en lugar de borrarlo',
    });
    expect(await findTag(tag._id)).not.toBeNull();
  });
});

describe.each(['get', 'put', 'delete'] as const)('%s /api/tags/:id', (method) => {
  const call = (id: string) =>
    request(app)[method](`/api/tags/${id}`).set('Cookie', authCookie(USER)).send({ name: 'Nuevo' });

  it('responde 403 si el tag es de otro usuario y no lo toca', async () => {
    const tag = await createTag('Oporto', OTHER_USER);

    expect((await call(tag._id.toString())).status).toBe(403);
    expect((await findTag(tag._id))?.name).toBe('Oporto');
  });

  it('responde 404 si no existe', async () => {
    expect((await call(new Types.ObjectId().toString())).status).toBe(404);
  });

  it('responde 400 si el id está mal formado', async () => {
    const res = await call('no-es-un-id');

    expect(res.status).toBe(400);
    expect(res.body).toEqual({ message: 'El id no es válido' });
  });
});
