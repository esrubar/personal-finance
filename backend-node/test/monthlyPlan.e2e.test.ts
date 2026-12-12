import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { Types } from 'mongoose';
import app from '../src/app';
import { SavingProjectModel } from '../src/savingProject/savingProjectModel';
import { CategoryBudgetModel } from '../src/categoryBudget/categoryBudgetModel';
import { SavingEntryModel } from '../src/savingEntry/savingEntryModel';
import { authCookie, createCategory, createSavingProject } from './helpers';

const URL = '/api/monthly-plan?month=12&year=2026';

describe('/api/monthly-plan?month=&year=', () => {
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

  it('GET /history devuelve los meses y las categorías del histórico', async () => {
    const res = await request(app)
      .get('/api/monthly-plan/history?month=3&year=2026')
      .set('Cookie', authCookie());

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      months: [
        { month: 12, year: 2025 },
        { month: 1, year: 2026 },
        { month: 2, year: 2026 },
      ],
      categories: [],
      projects: [],
    });
  });

  it('PUT acepta un plan sin budgets ni savings y redondea los importes a céntimos', async () => {
    const categoryId = (await createCategory())._id.toString();

    const res = await request(app)
      .put(URL)
      .set('Cookie', authCookie())
      .send({ budgets: [{ categoryId, amount: 10.456, extra: 'x' }] });

    expect(res.status).toBe(200);
    expect(res.body).toEqual([{ _id: expect.any(String), categoryId, amount: 10.46 }]);
  });

  it.each([
    [{ savings: [{ projectId: 'abc', amount: 1 }] }, 'El proyecto de ahorro no es válido'],
    [{ budgets: [{ amount: 1 }] }, 'La categoría es obligatoria'],
    [
      { savings: [{ projectId: new Types.ObjectId().toString(), amount: -5 }] },
      'Los importes del plan tienen que ser números mayores o iguales que 0',
    ],
    [
      { budgets: [{ categoryId: new Types.ObjectId().toString(), amount: '5' }] },
      'Los importes del plan tienen que ser números mayores o iguales que 0',
    ],
    [
      {
        budgets: [
          { categoryId: 'a'.repeat(24), amount: 1 },
          { categoryId: 'a'.repeat(24), amount: 2 },
        ],
      },
      'Hay categorías repetidas en el plan',
    ],
    [
      {
        savings: [
          { projectId: 'b'.repeat(24), amount: 1 },
          { projectId: 'b'.repeat(24), amount: 2 },
        ],
      },
      'Hay proyectos repetidos en el plan',
    ],
    [{ budgets: 'nada' }, 'El plan no es válido'],
    [[], 'El cuerpo de la petición no es válido'],
  ])('PUT responde 400 con %j y no guarda nada', async (body, message) => {
    const res = await request(app).put(URL).set('Cookie', authCookie()).send(body);

    expect(res.status).toBe(400);
    expect(res.body).toEqual({ message });
    expect(await CategoryBudgetModel.countDocuments()).toBe(0);
    expect(await SavingEntryModel.countDocuments()).toBe(0);
  });

  it.each([
    ['get', '/api/monthly-plan?month=13&year=2026', 'El mes debe estar entre 1 y 12'],
    ['get', '/api/monthly-plan/previous?month=0&year=2026', 'El mes debe estar entre 1 y 12'],
    ['get', '/api/monthly-plan/history?month=13&year=2026', 'El mes debe estar entre 1 y 12'],
    ['put', '/api/monthly-plan?month=1.5&year=2026', 'El mes debe estar entre 1 y 12'],
    ['get', '/api/monthly-plan?month=12&year=abc', 'El año no es válido'],
    ['get', '/api/monthly-plan', 'El mes debe estar entre 1 y 12. El año no es válido'],
  ] as const)('%s %s responde 400: %s', async (method, url, message) => {
    const res = await request(app)[method](url).set('Cookie', authCookie()).send({});

    expect(res.status).toBe(400);
    expect(res.body).toEqual({ message });
  });

  it.each([
    ['GET', URL],
    ['PUT', URL],
    ['GET', '/api/monthly-plan/previous?month=12&year=2026'],
    ['GET', '/api/monthly-plan/history?month=12&year=2026'],
  ])('%s %s pide sesión', async (method, url) => {
    const res = await request(app)[method === 'GET' ? 'get' : 'put'](url);

    expect(res.status).toBe(401);
  });
});
