import { describe, expect, it } from 'vitest';
import { Types } from 'mongoose';
import { createSavingEntry, deleteSavingEntry, updateSavingEntry } from './savingEntryService';
import { SavingEntryModel } from './savingEntryModel';
import { SavingProjectModel } from '../savingProject/savingsProjectModel';
import { USER, createSavingProject } from '../../test/helpers';

const projectAmount = async (id: Types.ObjectId) =>
  (await SavingProjectModel.findById(id).lean())?.amount;

describe('savingEntryService', () => {
  it('createSavingEntry suma la aportación al proyecto', async () => {
    const project = await createSavingProject(100);

    const entry = await createSavingEntry({ amount: 50, projectId: project._id }, USER);

    expect(entry.auditable.createdBy).toBe(USER);
    expect(await projectAmount(project._id)).toBe(150);
  });

  it('updateSavingEntry ajusta el proyecto con la diferencia', async () => {
    const project = await createSavingProject(100);
    const entry = await createSavingEntry({ amount: 50, projectId: project._id }, USER);

    await updateSavingEntry(entry._id.toString(), { amount: 20 }, USER);

    expect(await projectAmount(project._id)).toBe(120);
  });

  it('deleteSavingEntry resta la aportación del proyecto', async () => {
    const project = await createSavingProject(100);
    const entry = await createSavingEntry({ amount: 50, projectId: project._id }, USER);

    await deleteSavingEntry(entry._id.toString());

    expect(await SavingEntryModel.countDocuments()).toBe(0);
    expect(await projectAmount(project._id)).toBe(100);
  });

  it('deleteSavingEntry falla si la aportación no existe y no toca nada', async () => {
    const project = await createSavingProject(100);

    await expect(deleteSavingEntry(new Types.ObjectId().toString())).rejects.toThrow(
      'not found',
    );
    expect(await projectAmount(project._id)).toBe(100);
  });
});
