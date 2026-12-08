import mongoose, { ClientSession, Types } from 'mongoose';
import { createAuditable, updateAuditable } from '../auditable/auditableService';
import { adjustProjectBalance } from '../savingProject/projectBalance';
import { BadRequestError, ForbiddenError, NotFoundError } from '../errors/errors';
import { SavingEntryModel } from './savingEntryModel';
import { CreateSavingEntryInput, UpdateSavingEntryInput } from './savingEntrySchema';

/** Suma una aportación al saldo de su proyecto; falla si el proyecto no es válido. */
const creditProject = async (
  projectId: Types.ObjectId,
  amount: number,
  userName: string,
  session: ClientSession,
) => {
  if (!(await adjustProjectBalance(projectId, amount, userName, session))) {
    throw new BadRequestError('El proyecto de ahorro no existe');
  }
};

/** Busca una aportación dentro de la transacción y comprueba que sea del usuario. */
const findOwnSavingEntry = async (id: string, userName: string, session: ClientSession) => {
  const entry = await SavingEntryModel.findById(id).session(session);
  if (!entry) throw new NotFoundError('La aportación no existe');
  if (entry.auditable.createdBy !== userName) {
    throw new ForbiddenError('No tienes permiso para acceder a esta aportación');
  }
  return entry;
};

/**
 * Crea una aportación con los campos ya validados por `createSavingEntrySchema` y la suma al saldo
 * de su proyecto de ahorro; falla si el proyecto no existe o es de otro usuario.
 */
export const createSavingEntry = async (data: CreateSavingEntryInput, userName: string) =>
  mongoose.connection.transaction(async (session) => {
    const [entry] = await SavingEntryModel.create(
      [{ ...data, auditable: createAuditable(userName) }],
      { session },
    );

    await creditProject(entry.projectId, entry.amount, userName, session);
    return entry;
  });

/** Borra una aportación y la resta del saldo de su proyecto de ahorro. */
export const deleteSavingEntry = async (id: string, userName: string) =>
  mongoose.connection.transaction(async (session) => {
    const entry = await findOwnSavingEntry(id, userName, session);
    await entry.deleteOne({ session });

    await adjustProjectBalance(entry.projectId, -entry.amount, userName, session);
    return entry;
  });

/**
 * Actualiza una aportación y corrige el saldo del proyecto con la diferencia; si cambia de
 * proyecto, resta el importe antiguo del anterior y suma el nuevo al otro, que tiene que ser del
 * usuario.
 */
export const updateSavingEntry = async (
  id: string,
  data: UpdateSavingEntryInput,
  userName: string,
) =>
  mongoose.connection.transaction(async (session) => {
    const entry = await findOwnSavingEntry(id, userName, session);
    const oldProjectId = entry.projectId;
    const oldAmount = entry.amount;

    // Campos ya validados por `updateSavingEntrySchema`, que descarta los de control
    entry.set(data);
    Object.assign(entry.auditable, updateAuditable(entry.auditable, userName));
    await entry.save({ session });

    if (oldProjectId.equals(entry.projectId)) {
      const delta = entry.amount - oldAmount;
      // Si el proyecto ya se borró no hay saldo que ajustar, pero la aportación se puede editar
      if (delta !== 0) await adjustProjectBalance(oldProjectId, delta, userName, session);
    } else {
      await adjustProjectBalance(oldProjectId, -oldAmount, userName, session);
      await creditProject(entry.projectId, entry.amount, userName, session);
    }
    return entry;
  });

export const getSavingEntries = async (userName: string) => {
  return await SavingEntryModel.find({
    'auditable.createdBy': userName,
  })
    .sort({ date: -1 })
    .lean();
};
