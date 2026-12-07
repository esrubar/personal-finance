import { describe, expect, it } from 'vitest';
import request from 'supertest';
import app from '../src/app';
import { SavingProjectModel } from '../src/savingProject/savingProjectModel';
import { authCookie, createCategory, createSavingProject } from './helpers';

const URL = '/api/monthlyPlan/12/2026';

describe('/api/monthlyPlan/:month/:year', () => {
  it('PUT guarda el plan, GET lo devuelve y al reemplazarlo el proyecto sube la diferencia', async () => {
    const categoryId = (await createCategory())._id.toString();
    const project = await createSavingProject(1000);
    const projectId = project._id.toString();
    const save = (amount: number) =>
      request(app)
        .put(URL)
        .set('Cookie', authCookie())
        .send({ budgets: [{ categoryId, amount: 300 }], savings: [{ projectId, amount }] });

    const saved = await save(100);
    const loaded = await request(app).get(URL).set('Cookie', authCookie());
    await save(130);
    await save(130);

    expect(saved.status).toBe(200);
    expect(loaded.body).toEqual(saved.body);
    expect(loaded.body).toEqual([
      { _id: expect.any(String), categoryId, amount: 300 },
      { _id: expect.any(String), projectId, amount: 100 },
    ]);
    expect((await SavingProjectModel.findById(project._id).lean())?.amount).toBe(1130);
  });

  it('PUT responde 400 con el mensaje si el plan no es válido', async () => {
    const res = await request(app)
      .put(URL)
      .set('Cookie', authCookie())
      .send({ savings: [{ projectId: 'abc', amount: 1 }] });

    expect(res.status).toBe(400);
    expect(res.body).toMatchObject({ message: 'El proyecto de ahorro no existe' });
  });

  it('GET responde 400 si el mes no es válido', async () => {
    const res = await request(app).get('/api/monthlyPlan/13/2026').set('Cookie', authCookie());

    expect(res.status).toBe(400);
  });

  it.each([
    ['GET', URL],
    ['PUT', URL],
    ['GET', `${URL}/previous`],
  ])('%s %s pide sesión', async (method, url) => {
    const res = await request(app)[method === 'GET' ? 'get' : 'put'](url);

    expect(res.status).toBe(401);
  });
});
