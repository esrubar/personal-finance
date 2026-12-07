import { describe, expect, it } from 'vitest';
import { Types } from 'mongoose';
import {
  deleteSavingProject,
  getSavingProjectWithEntries,
  updateSavingProject,
} from './savingProjectService';
import { SavingProjectModel } from './savingProjectModel';
import { SavingEntryModel } from '../savingEntry/savingEntryModel';
import { createAuditable } from '../auditable/auditableService';
import {
  OTHER_USER,
  USER,
  createCategory,
  createExpenseDoc,
  createSavingProject,
} from '../../test/helpers';

const findProject = (id: Types.ObjectId) => SavingProjectModel.findById(id).lean();

describe('getSavingProjectWithEntries', () => {
  it('incluye la categoría y el _id en las líneas de gasto, pero no en las aportaciones', async () => {
    const category = await createCategory('Viajes');
    const project = await createSavingProject(1000);

    const contribution = await SavingEntryModel.create({
      projectId: project._id,
      amount: 300,
      date: new Date('2026-01-01'),
      note: 'Aportación',
      auditable: createAuditable(USER),
    });
    const expense = await createExpenseDoc({
      amount: 120,
      category: category._id,
      projectId: project._id,
      transactionDate: new Date('2026-02-01'),
      description: 'Hotel',
    });

    const result = await getSavingProjectWithEntries(project._id.toString(), USER);

    expect(result.savingEntries).toHaveLength(2);
    const [expenseLine, contributionLine] = result.savingEntries;

    expect(expenseLine).toMatchObject({ amount: -120, note: 'Hotel' });
    expect(expenseLine._id?.toString()).toBe(expense._id.toString());
    expect(expenseLine.category?.name).toBe('Viajes');
    expect(expenseLine.category?._id.toString()).toBe(category._id.toString());

    expect(contributionLine._id?.toString()).toBe(contribution._id.toString());
    expect(contributionLine.category).toBeUndefined();
  });
});

describe('updateSavingProject', () => {
  it('actualiza un proyecto propio', async () => {
    const project = await createSavingProject(1000);

    const updated = await updateSavingProject(
      project._id.toString(),
      { name: 'Coche', goal: 5000, status: 'paused' },
      USER,
    );

    expect(updated.name).toBe('Coche');
    expect(await findProject(project._id)).toMatchObject({
      name: 'Coche',
      goal: 5000,
      status: 'paused',
      amount: 1000,
    });
  });

  it('rechaza un proyecto de otro usuario y no lo modifica', async () => {
    const project = await createSavingProject(1000, OTHER_USER);
    const before = await findProject(project._id);

    await expect(
      updateSavingProject(project._id.toString(), { name: 'Robado', amount: 0 }, USER),
    ).rejects.toMatchObject({ status: 403 });

    expect(await findProject(project._id)).toEqual(before);
  });

  it('responde 404 si el proyecto no existe', async () => {
    await expect(
      updateSavingProject(new Types.ObjectId().toString(), { name: 'Nada' }, USER),
    ).rejects.toMatchObject({ status: 404 });
  });

  it('ignora el auditable que envía el cliente', async () => {
    const project = await createSavingProject(1000);

    await updateSavingProject(
      project._id.toString(),
      {
        name: 'Coche',
        auditable: {
          createdBy: OTHER_USER,
          updatedBy: OTHER_USER,
          createdAt: new Date(0),
          updatedAt: new Date(0),
        },
        'auditable.createdBy': OTHER_USER,
      },
      USER,
    );

    const saved = await findProject(project._id);
    expect(saved?.name).toBe('Coche');
    expect(saved?.auditable).toMatchObject({
      createdBy: USER,
      updatedBy: USER,
      createdAt: project.auditable.createdAt,
    });
  });

  it('ignora el _id que envía el cliente', async () => {
    const project = await createSavingProject(1000);

    await updateSavingProject(
      project._id.toString(),
      { _id: new Types.ObjectId().toString(), name: 'Coche' },
      USER,
    );

    expect((await findProject(project._id))?.name).toBe('Coche');
  });
});

describe('deleteSavingProject', () => {
  it('borra un proyecto propio', async () => {
    const project = await createSavingProject();

    await deleteSavingProject(project._id.toString(), USER);

    expect(await findProject(project._id)).toBeNull();
  });

  it('rechaza un proyecto de otro usuario y no lo borra', async () => {
    const project = await createSavingProject(1000, OTHER_USER);
    const before = await findProject(project._id);

    // Los datos se comprueban primero: no basta con que falle, tiene que fallar antes de borrar
    const error = await deleteSavingProject(project._id.toString(), USER).catch((e) => e);

    expect(await findProject(project._id)).toEqual(before);
    expect(error).toMatchObject({ status: 403 });
  });

  it('responde 404 si el proyecto no existe', async () => {
    await expect(deleteSavingProject(new Types.ObjectId().toString(), USER)).rejects.toMatchObject({
      status: 404,
    });
  });

  describe('con movimientos', () => {
    const createEntry = (projectId: Types.ObjectId, userName = USER) =>
      SavingEntryModel.create({
        projectId,
        amount: 100,
        date: new Date('2026-01-01'),
        auditable: createAuditable(userName),
      });

    it.each([
      {
        uses: 'aportaciones',
        create: async (project: Types.ObjectId) => {
          await createEntry(project);
          await createEntry(project);
        },
        usage: '2 aportaciones',
      },
      {
        uses: 'un gasto',
        create: async (project: Types.ObjectId) => {
          const category = await createCategory();
          await createExpenseDoc({ amount: 10, category: category._id, projectId: project });
        },
        usage: '1 gasto',
      },
      {
        uses: 'de todo',
        create: async (project: Types.ObjectId) => {
          const category = await createCategory();
          await createEntry(project);
          await createExpenseDoc({ amount: 10, category: category._id, projectId: project });
          await createExpenseDoc({ amount: 20, category: category._id, projectId: project });
        },
        usage: '1 aportación y 2 gastos',
      },
    ])('si tiene $uses responde 409 y no lo borra', async ({ create, usage }) => {
      const project = await createSavingProject();
      await create(project._id);

      await expect(deleteSavingProject(project._id.toString(), USER)).rejects.toMatchObject({
        status: 409,
        message: `El proyecto de ahorro tiene ${usage}; márcalo como completado o pausado en lugar de borrarlo`,
      });

      expect(await findProject(project._id)).not.toBeNull();
    });

    it('no cuenta los movimientos de otro usuario', async () => {
      const project = await createSavingProject();
      const category = await createCategory('Comida', OTHER_USER);
      await createEntry(project._id, OTHER_USER);
      await createExpenseDoc({
        amount: 10,
        category: category._id,
        projectId: project._id,
        userName: OTHER_USER,
      });

      await deleteSavingProject(project._id.toString(), USER);

      expect(await findProject(project._id)).toBeNull();
    });

    it('no cuenta los movimientos de otro proyecto', async () => {
      const project = await createSavingProject();
      const other = await createSavingProject();
      const category = await createCategory();
      await createEntry(other._id);
      await createExpenseDoc({ amount: 10, category: category._id, projectId: other._id });

      await deleteSavingProject(project._id.toString(), USER);

      expect(await findProject(project._id)).toBeNull();
    });
  });
});
