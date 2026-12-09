import { describe, expect, it } from 'vitest';
import request from 'supertest';
import app from '../src/app';
import { createAuditable } from '../src/auditable/auditableService';
import { CategoryBudgetModel } from '../src/categoryBudget/categoryBudgetModel';
import { UserRepository } from '../src/user/userRepository';
import { USER, authCookie, createCategory, createSavingProject } from './helpers';

const get = (url: string) => request(app).get(url).set('Cookie', authCookie());

const createBudget = async () =>
  CategoryBudgetModel.create({
    categoryId: (await createCategory())._id.toString(),
    month: 5,
    year: 2026,
    budgetAmount: 100,
    auditable: createAuditable(USER),
  });

describe('las respuestas identifican las entidades con _id', () => {
  it('GET /api/category-budgets', async () => {
    const budget = await createBudget();

    const res = await get('/api/category-budgets');

    expect(res.body).toHaveLength(1);
    expect(res.body[0]).toMatchObject({ _id: budget._id.toString(), categoryName: 'Comida' });
    expect(res.body[0]).not.toHaveProperty('id');
  });

  it('GET /api/saving-projects/:id/entries', async () => {
    const project = await createSavingProject(100);

    const res = await get(`/api/saving-projects/${project._id}/entries`);

    expect(res.body).toMatchObject({ _id: project._id.toString(), name: 'Vacaciones' });
    expect(res.body).not.toHaveProperty('id');
  });

  it('GET /api/monthly-plan/previous?month=&year=', async () => {
    const budget = await createBudget();

    const res = await get('/api/monthly-plan/previous?month=6&year=2026');

    expect(res.body).toEqual([
      { _id: budget._id.toString(), categoryId: budget.categoryId, amount: 100 },
    ]);
  });

  it('POST /login y GET /api/auth/me', async () => {
    const user = await UserRepository.create('carol', 'secreta');
    const expected = { _id: user._id.toString(), name: 'carol', role: 'user' };
    const agent = request.agent(app);

    const login = await agent.post('/login').send({ name: 'carol', password: 'secreta' });
    const me = await agent.get('/api/auth/me');

    expect(login.body).toEqual(expected);
    expect(me.body.user).toMatchObject(expected);
    expect(me.body.user).not.toHaveProperty('id');
  });
});
