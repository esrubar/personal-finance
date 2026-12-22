import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import app from '../src/app';
import { CategoryBudgetModel } from '../src/categoryBudget/categoryBudgetModel';
import { CategoryModel } from '../src/category/categoryModel';
import { TagModel } from '../src/tag/tagModel';
import { UserRole } from '../src/user/user';
import { UserModel } from '../src/user/userModel';
import { authCookie, testUser } from './helpers';

// Los índices únicos tienen que existir antes de probar los repetidos
beforeAll(async () => {
  await Promise.all([UserModel.init(), TagModel.init(), CategoryBudgetModel.init()]);
});

type Agent = ReturnType<typeof request.agent>;

const PASSWORD = 'secreta';
const PERIOD = 'month=5&year=2026';

const register = async (name: string): Promise<string> => {
  const res = await request(app).post('/register').send({ name, password: PASSWORD });
  expect(res.status).toBe(200);
  return res.body._id;
};

const login = async (name: string): Promise<Agent> => {
  const agent = request.agent(app);
  expect((await agent.post('/login').send({ name, password: PASSWORD })).status).toBe(200);
  return agent;
};

const admin = authCookie(testUser('admin'), UserRole.ADMIN);
const rename = async (id: string, name: string) => {
  const res = await request(app).put(`/api/users/${id}`).set('Cookie', admin).send({ name });
  expect(res.status).toBe(200);
};
const remove = async (id: string) => {
  const res = await request(app).delete(`/api/users/${id}`).set('Cookie', admin);
  expect(res.status).toBe(204);
};

const create = async (agent: Agent, path: string, body: object): Promise<string> => {
  const res = await agent.post(`/api/${path}`).send(body);
  expect(res.status, JSON.stringify(res.body)).toBe(201);
  return res.body._id;
};

const createBasics = async (agent: Agent) => {
  const categoryId = await create(agent, 'categories', { name: 'Comida', type: 'expense' });
  const tagId = await create(agent, 'tags', { name: 'Oporto' });
  return { categoryId, tagId };
};

/** Crea al menos un documento de cada tipo y devuelve los ids que hacen falta para leerlos. */
const createEverything = async (agent: Agent) => {
  const { categoryId, tagId } = await createBasics(agent);
  const projectId = await create(agent, 'saving-projects', {
    name: 'Viaje',
    amount: 500,
    status: 'active',
  });
  const movement = {
    category: categoryId,
    transactionDate: '2026-05-10',
    description: 'Cena',
    tagIds: [tagId],
  };
  const expenseId = await create(agent, 'expenses', { ...movement, amount: 80 });
  await create(agent, 'expenses', { ...movement, amount: 30, projectId });
  const incomeId = await create(agent, 'incomes', {
    ...movement,
    amount: 20,
    linkedExpenseId: expenseId,
  });
  const budgetId = await create(agent, 'category-budgets', {
    categoryId,
    month: 5,
    year: 2026,
    budgetAmount: 200,
  });
  await create(agent, 'saving-entries', { projectId, amount: 40, date: '2026-05-03' });
  return { categoryId, tagId, projectId, expenseId, incomeId, budgetId };
};

type Ids = Awaited<ReturnType<typeof createEverything>>;

const LIST_URLS = [
  '/api/categories',
  '/api/categories/enabled',
  '/api/tags',
  '/api/saving-projects',
  '/api/category-budgets',
  '/api/expenses?from=2026-05-01&to=2026-05-31',
  '/api/incomes?from=2026-05-01&to=2026-05-31',
  `/api/expenses/monthly-totals?${PERIOD}`,
  '/api/expenses/by-description?description=Cena',
  `/api/overview?${PERIOD}`,
  `/api/overview/stats?${PERIOD}`,
  `/api/monthly-plan?${PERIOD}`,
  '/api/monthly-plan/previous?month=6&year=2026',
  '/api/monthly-plan/history?month=6&year=2026',
];

const detailUrls = (ids: Ids) => [
  `/api/categories/${ids.categoryId}`,
  `/api/tags/${ids.tagId}`,
  `/api/tags/${ids.tagId}/summary`,
  `/api/saving-projects/${ids.projectId}`,
  `/api/saving-projects/${ids.projectId}/entries`,
  `/api/expenses/${ids.expenseId}`,
  `/api/incomes/${ids.incomeId}`,
];

const readAll = async (agent: Agent, urls: string[]) => {
  const result: Record<string, unknown> = {};
  for (const url of urls) {
    const res = await agent.get(url);
    expect(res.ok, url).toBe(true);
    result[url] = res.body;
  }
  return result;
};

describe('los datos son del usuario, no de su nombre', () => {
  let id: string;
  let agent: Agent;

  beforeEach(async () => {
    id = await register('carol');
    agent = await login('carol');
  });

  it('al renombrar a un usuario sigue viendo exactamente lo mismo', async () => {
    const ids = await createEverything(agent);
    const urls = [...LIST_URLS, ...detailUrls(ids)];
    const before = await readAll(agent, urls);
    expect(before['/api/categories']).toHaveLength(1);
    expect(before[`/api/overview/stats?${PERIOD}`]).toMatchObject({ expenses: 60, savings: 40 });

    await rename(id, 'carolina');

    // Con la sesión que ya tenía abierta y al volver a entrar
    expect(await readAll(agent, urls)).toEqual(before);
    expect(await readAll(await login('carolina'), urls)).toEqual(before);
  });

  it('después de renombrarlo puede editar y borrar lo que tenía', async () => {
    const { expenseId, budgetId, incomeId } = await createEverything(agent);
    await rename(id, 'carolina');
    const renamed = await login('carolina');

    const edited = await renamed.put(`/api/expenses/${expenseId}`).send({ amount: 90 });
    expect(edited.status).toBe(200);
    // La auditoría conserva quién lo creó y apunta el nombre nuevo en el último cambio
    expect(edited.body.auditable).toMatchObject({ createdBy: 'carol', updatedBy: 'carolina' });
    expect((await renamed.delete(`/api/category-budgets/${budgetId}`)).status).toBe(204);
    expect((await renamed.delete(`/api/incomes/${incomeId}`)).status).toBe(204);
  });

  it.each([
    ['renombra', () => rename(id, 'carolina')],
    ['borra', () => remove(id)],
  ])('si se %s, quien se registra con su nombre anterior no ve sus datos', async (_case, free) => {
    const ids = await createEverything(agent);
    await free();
    await register('carol');
    const newcomer = await login('carol');
    const stranger = await login(await register('erika').then(() => 'erika'));

    // Ve lo mismo que alguien recién registrado con cualquier otro nombre
    const seen = await readAll(newcomer, LIST_URLS);
    expect(seen).toEqual(await readAll(stranger, LIST_URLS));
    expect(seen['/api/categories']).toEqual([]);
    for (const url of detailUrls(ids)) {
      expect((await newcomer.get(url)).status, url).toBe(403);
    }

    // Y puede usar los mismos nombres de tag sin chocar con los del anterior
    await createBasics(newcomer);
  });
});

describe('documentos sin userId (sin migrar)', () => {
  it('no son de nadie: no se listan y al abrirlos se responde 403', async () => {
    const { insertedId } = await CategoryModel.collection.insertOne({
      name: 'Antigua',
      isEnabled: true,
      auditable: { createdBy: 'alice', updatedBy: 'alice' },
    });

    const list = await request(app).get('/api/categories').set('Cookie', authCookie());
    const detail = await request(app)
      .get(`/api/categories/${insertedId}`)
      .set('Cookie', authCookie());

    expect(list.body).toEqual([]);
    expect(detail.status).toBe(403);
  });
});
