import { afterEach, describe, expect, it, vi } from 'vitest';
import mongoose, { Types } from 'mongoose';
import { createSavingEntry, deleteSavingEntry, updateSavingEntry } from './savingEntryService';
import { SavingEntryModel } from './savingEntryModel';
import { SavingProjectModel } from '../savingProject/savingsProjectModel';
import { USER, createSavingProject } from '../../test/helpers';

const projectAmount = async (id: Types.ObjectId) =>
  (await SavingProjectModel.findById(id).lean())?.amount;

/**
 * Hace que el primer commit falle con un TransientTransactionError real: aborta la transacción en
 * el servidor justo antes, así que MongoDB rechaza el commit.
 */
const failFirstCommit = () => {
  const { ClientSession } = mongoose.mongo;
  const commit = ClientSession.prototype.commitTransaction;
  return vi
    .spyOn(ClientSession.prototype, 'commitTransaction')
    .mockImplementationOnce(async function (this: mongoose.mongo.ClientSession) {
      await mongoose.connection.db!.admin().command({ abortTransaction: 1 }, { session: this });
      return commit.call(this);
    });
};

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

    await expect(deleteSavingEntry(new Types.ObjectId().toString())).rejects.toThrow('not found');
    expect(await projectAmount(project._id)).toBe(100);
  });

  describe('si el commit falla por un error temporal, reintenta y aplica el importe una vez', () => {
    let commitSpy: ReturnType<typeof failFirstCommit> | undefined;

    afterEach(() => commitSpy?.mockRestore());

    it('createSavingEntry', async () => {
      const project = await createSavingProject(100);
      commitSpy = failFirstCommit();

      const entry = await createSavingEntry({ amount: 50, projectId: project._id }, USER);

      expect(commitSpy).toHaveBeenCalledTimes(2);
      const entries = await SavingEntryModel.find().lean();
      expect(entries.map((e) => e._id.toString())).toEqual([entry._id.toString()]);
      expect(await projectAmount(project._id)).toBe(150);
    });

    it('updateSavingEntry', async () => {
      const project = await createSavingProject(100);
      const entry = await createSavingEntry({ amount: 50, projectId: project._id }, USER);
      commitSpy = failFirstCommit();

      const updated = await updateSavingEntry(entry._id.toString(), { amount: 20 }, USER);

      expect(commitSpy).toHaveBeenCalledTimes(2);
      expect(updated.amount).toBe(20);
      expect(await projectAmount(project._id)).toBe(120);
    });

    it('deleteSavingEntry', async () => {
      const project = await createSavingProject(100);
      const entry = await createSavingEntry({ amount: 50, projectId: project._id }, USER);
      commitSpy = failFirstCommit();

      await deleteSavingEntry(entry._id.toString());

      expect(commitSpy).toHaveBeenCalledTimes(2);
      expect(await SavingEntryModel.countDocuments()).toBe(0);
      expect(await projectAmount(project._id)).toBe(100);
    });
  });
});
