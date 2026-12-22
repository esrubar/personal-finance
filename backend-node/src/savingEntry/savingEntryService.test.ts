import { afterEach, describe, expect, it, vi } from 'vitest';
import mongoose, { Types } from 'mongoose';
import { createSavingEntry, deleteSavingEntry, updateSavingEntry } from './savingEntryService';
import { SavingEntryModel } from './savingEntryModel';
import { SavingProjectModel } from '../savingProject/savingProjectModel';
import { OTHER_USER, USER, createSavingProject } from '../../test/helpers';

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

    const entry = await createSavingEntry({ amount: 50, projectId: project._id.toString() }, USER);

    expect(entry.auditable.createdBy).toBe(USER.name);
    expect(await projectAmount(project._id)).toBe(150);
  });

  it('updateSavingEntry ajusta el proyecto con la diferencia', async () => {
    const project = await createSavingProject(100);
    const entry = await createSavingEntry({ amount: 50, projectId: project._id.toString() }, USER);

    await updateSavingEntry(entry._id.toString(), { amount: 20 }, USER);

    expect(await projectAmount(project._id)).toBe(120);
  });

  it('deleteSavingEntry resta la aportación del proyecto', async () => {
    const project = await createSavingProject(100);
    const entry = await createSavingEntry({ amount: 50, projectId: project._id.toString() }, USER);

    await deleteSavingEntry(entry._id.toString(), USER);

    expect(await SavingEntryModel.countDocuments()).toBe(0);
    expect(await projectAmount(project._id)).toBe(100);
  });

  it('deleteSavingEntry falla si la aportación no existe y no toca nada', async () => {
    const project = await createSavingProject(100);

    await expect(deleteSavingEntry(new Types.ObjectId().toString(), USER)).rejects.toMatchObject({
      status: 404,
    });
    expect(await projectAmount(project._id)).toBe(100);
  });

  it('updateSavingEntry falla si la aportación no existe', async () => {
    await expect(
      updateSavingEntry(new Types.ObjectId().toString(), { amount: 20 }, USER),
    ).rejects.toMatchObject({ status: 404 });
  });

  it('updateSavingEntry mueve el importe al cambiar de proyecto', async () => {
    const from = await createSavingProject(100);
    const to = await createSavingProject(500);
    const entry = await createSavingEntry({ amount: 50, projectId: from._id.toString() }, USER);

    await updateSavingEntry(
      entry._id.toString(),
      { amount: 20, projectId: to._id.toString() },
      USER,
    );

    expect(await projectAmount(from._id)).toBe(100);
    expect(await projectAmount(to._id)).toBe(520);
  });

  it('updateSavingEntry permite editar una aportación cuyo proyecto ya se borró', async () => {
    const project = await createSavingProject(100);
    const entry = await createSavingEntry({ amount: 50, projectId: project._id.toString() }, USER);
    await SavingProjectModel.deleteOne({ _id: project._id });

    const updated = await updateSavingEntry(entry._id.toString(), { amount: 20 }, USER);

    expect(updated.amount).toBe(20);
  });

  // Qué campos acepta el cliente (lista blanca, ids bien formados) lo deciden los esquemas: ver
  // savingEntrySchema.test.ts y test/savingEntry.e2e.test.ts
  describe('permisos', () => {
    const findEntry = (id: Types.ObjectId) => SavingEntryModel.findById(id).lean();

    it('createSavingEntry no guarda la aportación si el proyecto es de otro usuario', async () => {
      const foreign = await createSavingProject(100, OTHER_USER);

      const error = await createSavingEntry(
        { amount: 50, projectId: foreign._id.toString() },
        USER,
      ).catch((e) => e);

      expect(await projectAmount(foreign._id)).toBe(100);
      expect(await SavingEntryModel.countDocuments()).toBe(0);
      expect(error).toMatchObject({ status: 400 });
    });

    it('createSavingEntry no guarda la aportación si el proyecto no existe', async () => {
      const error = await createSavingEntry(
        { amount: 50, projectId: new Types.ObjectId().toString() },
        USER,
      ).catch((e) => e);

      expect(await SavingEntryModel.countDocuments()).toBe(0);
      expect(error).toMatchObject({ status: 400 });
    });

    it('updateSavingEntry rechaza una aportación de otro usuario y no cambia nada', async () => {
      const foreign = await createSavingProject(100, OTHER_USER);
      const entry = await createSavingEntry(
        { amount: 50, projectId: foreign._id.toString() },
        OTHER_USER,
      );
      const before = await findEntry(entry._id);

      const error = await updateSavingEntry(entry._id.toString(), { amount: 20 }, USER).catch(
        (e) => e,
      );

      expect(await findEntry(entry._id)).toEqual(before);
      expect(await projectAmount(foreign._id)).toBe(150);
      expect(error).toMatchObject({ status: 403 });
    });

    it('updateSavingEntry no mueve la aportación a un proyecto de otro usuario', async () => {
      const project = await createSavingProject(100);
      const foreign = await createSavingProject(500, OTHER_USER);
      const entry = await createSavingEntry(
        { amount: 50, projectId: project._id.toString() },
        USER,
      );
      const before = await findEntry(entry._id);

      const error = await updateSavingEntry(
        entry._id.toString(),
        { amount: 20, projectId: foreign._id.toString() },
        USER,
      ).catch((e) => e);

      expect(await findEntry(entry._id)).toEqual(before);
      expect(await projectAmount(project._id)).toBe(150);
      expect(await projectAmount(foreign._id)).toBe(500);
      expect(error).toMatchObject({ status: 400 });
    });

    it('deleteSavingEntry rechaza una aportación de otro usuario y no cambia nada', async () => {
      const foreign = await createSavingProject(100, OTHER_USER);
      const entry = await createSavingEntry(
        { amount: 50, projectId: foreign._id.toString() },
        OTHER_USER,
      );
      const before = await findEntry(entry._id);

      const error = await deleteSavingEntry(entry._id.toString(), USER).catch((e) => e);

      expect(await findEntry(entry._id)).toEqual(before);
      expect(await projectAmount(foreign._id)).toBe(150);
      expect(error).toMatchObject({ status: 403 });
    });
  });

  describe('si el commit falla por un error temporal, reintenta y aplica el importe una vez', () => {
    let commitSpy: ReturnType<typeof failFirstCommit> | undefined;

    afterEach(() => commitSpy?.mockRestore());

    it('createSavingEntry', async () => {
      const project = await createSavingProject(100);
      commitSpy = failFirstCommit();

      const entry = await createSavingEntry(
        { amount: 50, projectId: project._id.toString() },
        USER,
      );

      expect(commitSpy).toHaveBeenCalledTimes(2);
      const entries = await SavingEntryModel.find().lean();
      expect(entries.map((e) => e._id.toString())).toEqual([entry._id.toString()]);
      expect(await projectAmount(project._id)).toBe(150);
    });

    it('updateSavingEntry', async () => {
      const project = await createSavingProject(100);
      const entry = await createSavingEntry(
        { amount: 50, projectId: project._id.toString() },
        USER,
      );
      commitSpy = failFirstCommit();

      const updated = await updateSavingEntry(entry._id.toString(), { amount: 20 }, USER);

      expect(commitSpy).toHaveBeenCalledTimes(2);
      expect(updated.amount).toBe(20);
      expect(await projectAmount(project._id)).toBe(120);
    });

    it('deleteSavingEntry', async () => {
      const project = await createSavingProject(100);
      const entry = await createSavingEntry(
        { amount: 50, projectId: project._id.toString() },
        USER,
      );
      commitSpy = failFirstCommit();

      await deleteSavingEntry(entry._id.toString(), USER);

      expect(commitSpy).toHaveBeenCalledTimes(2);
      expect(await SavingEntryModel.countDocuments()).toBe(0);
      expect(await projectAmount(project._id)).toBe(100);
    });
  });
});
