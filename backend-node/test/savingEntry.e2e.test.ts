import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { Types } from 'mongoose';
import app from '../src/app';
import { SavingEntryModel } from '../src/savingEntry/savingEntryModel';
import { SavingProjectModel } from '../src/savingProject/savingProjectModel';
import { ownedBy } from '../src/auditable/auditableService';
import { OTHER_USER, USER, authCookie, createSavingProject } from './helpers';

const projectAmount = async (id: Types.ObjectId) =>
  (await SavingProjectModel.findById(id).lean())?.amount;

const post = (body: unknown) =>
  request(app)
    .post('/api/saving-entries')
    .set('Cookie', authCookie(USER))
    .send(body as object);

describe('POST /api/saving-entries', () => {
  it('crea la aportación, la suma al proyecto y la audita con el usuario de la sesión', async () => {
    const project = await createSavingProject(100);

    const res = await post({
      projectId: project._id.toString(),
      amount: 50,
      note: 'Paga extra',
      date: '2026-06-30T00:00:00.000Z',
    });

    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ amount: 50, note: 'Paga extra' });
    expect(res.body.auditable.createdBy).toBe(USER.name);
    expect(await projectAmount(project._id)).toBe(150);
  });

  it('ignora _id, auditable y otros campos y no pisa otra aportación', async () => {
    const foreign = await createSavingProject(100, OTHER_USER);
    const existing = await SavingEntryModel.create({
      amount: 50,
      projectId: foreign._id,
      ...ownedBy(OTHER_USER),
    });
    const project = await createSavingProject(100);

    const res = await post({
      _id: existing._id.toString(),
      projectId: project._id.toString(),
      amount: 10,
      extra: 'x',
      auditable: { createdBy: OTHER_USER.name },
      'auditable.createdBy': OTHER_USER.name,
    });

    expect(res.status).toBe(201);
    expect(res.body._id).not.toBe(existing._id.toString());
    expect(await SavingEntryModel.findById(existing._id).lean()).toMatchObject({
      amount: 50,
      auditable: { createdBy: OTHER_USER.name },
    });
    const created = await SavingEntryModel.findById(res.body._id).lean();
    expect(created).not.toHaveProperty('extra');
    expect(created?.auditable.createdBy).toBe(USER.name);
  });

  it.each([
    [{}, 'El proyecto de ahorro es obligatorio. El importe es obligatorio'],
    [{ amount: '50' }, 'El importe debe ser un número'],
    [{ projectId: 'no-es-un-id' }, 'El proyecto de ahorro no es válido'],
    [{ projectId: { $ne: null } }, 'El proyecto de ahorro no es válido'],
    [{ date: 'ayer' }, 'La fecha no es válida'],
    [{ note: 5 }, 'La nota debe ser un texto'],
  ])('responde 400 con %j y no guarda nada', async (change, message) => {
    const project = await createSavingProject(100);
    const body = Object.keys(change).length
      ? { projectId: project._id.toString(), amount: 50, ...change }
      : {};

    const res = await post(body);

    expect(res.status).toBe(400);
    expect(res.body).toEqual({ message });
    expect(await SavingEntryModel.countDocuments()).toBe(0);
    expect(await projectAmount(project._id)).toBe(100);
  });

  it('responde 400 si el proyecto es de otro usuario y no guarda nada', async () => {
    const foreign = await createSavingProject(100, OTHER_USER);

    const res = await post({ projectId: foreign._id.toString(), amount: 50 });

    expect(res.status).toBe(400);
    expect(res.body).toEqual({ message: 'El proyecto de ahorro no existe' });
    expect(await SavingEntryModel.countDocuments()).toBe(0);
    expect(await projectAmount(foreign._id)).toBe(100);
  });
});
