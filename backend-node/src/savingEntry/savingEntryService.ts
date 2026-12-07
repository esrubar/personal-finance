import mongoose, { ClientSession, Types } from 'mongoose';
import { createAuditable, updateAuditable } from '../auditable/auditableService';
import { adjustProjectBalance } from '../savingProject/projectBalance';
import { BadRequestError, ForbiddenError, NotFoundError } from '../errors/errors';
import { SavingEntryModel } from './savingEntryModel';
import { SavingEntry } from './savingEntry';

type SavingEntryInput = Partial<Pick<SavingEntry, 'amount' | 'note' | 'date' | 'projectId'>>;

/**
 * Campos de una aportación que puede enviar el cliente (lista blanca). El resto (`_id`,
 * `auditable`...) los pone el servidor. Que el proyecto sea del usuario lo comprueba
 * `creditProject`; aquí solo se rechaza un id mal formado.
 */
const pickSavingEntryFields = (data: any): SavingEntryInput => {
  const fields: SavingEntryInput = {};
  if (data.amount !== undefined) fields.amount = data.amount;
  if (data.note !== undefined) fields.note = data.note;
  if (data.date !== undefined) fields.date = data.date;
  if (data.projectId !== undefined) {
    const { projectId } = data;
    const isValid =
      (typeof projectId === 'string' || projectId instanceof Types.ObjectId) &&
      Types.ObjectId.isValid(projectId);
    if (!isValid) throw new BadRequestError('El proyecto de ahorro no existe');
    fields.projectId = new Types.ObjectId(projectId);
  }
  return fields;
};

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

/** Crea una aportación y la suma al saldo de su proyecto de ahorro. */
export const createSavingEntry = async (data: any, userName: string) =>
  mongoose.connection.transaction(async (session) => {
    const [entry] = await SavingEntryModel.create(
      [{ ...pickSavingEntryFields(data), auditable: createAuditable(userName) }],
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
 * proyecto, resta el importe antiguo del anterior y suma el nuevo al otro.
 */
export const updateSavingEntry = async (id: string, data: any, userName: string) =>
  mongoose.connection.transaction(async (session) => {
    const entry = await findOwnSavingEntry(id, userName, session);
    const oldProjectId = entry.projectId;
    const oldAmount = entry.amount;

    // Solo los campos permitidos: los de control no se aceptan del cliente
    entry.set(pickSavingEntryFields(data));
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
