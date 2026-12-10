import { Types } from 'mongoose';
import { createAuditable, updateAuditable } from '../auditable/auditableService';
import { SavingProjectModel } from './savingProjectModel';
import { SavingEntryModel } from '../savingEntry/savingEntryModel';
import { SavingProjectWithEntries } from './savingProject';
import { ExpenseModel } from '../expense/expenseModel';
import { SavingEntryDto } from '../savingEntry/savingEntry';
import { ConflictError, ForbiddenError, NotFoundError } from '../errors/errors';
import { describeCounts } from '../utils/countSummary';
import { CreateSavingProjectInput, UpdateSavingProjectInput } from './savingProjectSchema';

/** Crea un proyecto de ahorro con los campos ya validados por `createSavingProjectSchema`. */
export const createSavingProject = async (data: CreateSavingProjectInput, userName: string) =>
  SavingProjectModel.create({
    ...data,
    // `null` es un objetivo vacío: al crear, basta con no guardarlo
    goal: data.goal ?? undefined,
    auditable: createAuditable(userName),
  });

export const getSavingProjects = async (userName: string) => {
  return SavingProjectModel.find({
    'auditable.createdBy': userName,
  })
    .sort({ name: 1 })
    .lean();
};

/** Busca un proyecto de ahorro y comprueba que sea del usuario. */
const findOwnSavingProject = async (id: string, userName: string) => {
  const savingProject = await SavingProjectModel.findById(id);
  if (!savingProject) throw new NotFoundError('El proyecto de ahorro no existe');
  if (savingProject.auditable.createdBy !== userName) {
    throw new ForbiddenError('No tienes permiso para acceder a este proyecto de ahorro');
  }
  return savingProject;
};

export const getSavingProjectById = async (id: string, userName: string) =>
  findOwnSavingProject(id, userName);

/**
 * Actualiza un proyecto de ahorro propio con los campos ya validados por
 * `updateSavingProjectSchema`, que descarta los de control (`_id`, `auditable`...).
 */
export const updateSavingProject = async (
  id: string,
  data: UpdateSavingProjectInput,
  userName: string,
) => {
  const savingProject = await findOwnSavingProject(id, userName);

  savingProject.set(data);
  Object.assign(savingProject.auditable, updateAuditable(savingProject.auditable, userName));

  await savingProject.save();
  return savingProject;
};

/**
 * Borra un proyecto de ahorro propio. Si alguna aportación o gasto del usuario lo usa, no lo borra
 * y responde 409: se dejarían movimientos huérfanos. En su lugar hay que cambiarle el estado.
 */
export const deleteSavingProject = async (id: string, userName: string) => {
  const savingProject = await findOwnSavingProject(id, userName);

  const filter = { 'auditable.createdBy': userName, projectId: savingProject._id };
  const [entries, expenses] = await Promise.all([
    SavingEntryModel.countDocuments(filter),
    ExpenseModel.countDocuments(filter),
  ]);
  const usage = describeCounts([
    { count: entries, singular: 'aportación', plural: 'aportaciones' },
    { count: expenses, singular: 'gasto', plural: 'gastos' },
  ]);
  if (usage) {
    throw new ConflictError(
      `El proyecto de ahorro tiene ${usage}; márcalo como completado o pausado en lugar de borrarlo`,
    );
  }

  await savingProject.deleteOne();
};

export const getSavingProjectWithEntries = async (
  id: string,
  userName: string,
): Promise<SavingProjectWithEntries> => {
  const savingProject = await findOwnSavingProject(id, userName);

  const savingEntries: SavingEntryDto[] = await SavingEntryModel.find({
    'auditable.createdBy': userName,
    projectId: savingProject._id,
  })
    .sort({ date: -1 })
    .lean();

  const expenses = await ExpenseModel.find({
    projectId: savingProject._id,
    'auditable.createdBy': userName,
  })
    .select('_id projectId category realAmount transactionDate description')
    .populate<{ category: { _id: Types.ObjectId; name: string } | null }>('category', 'name')
    .sort({ transactionDate: -1 })
    .lean();

  const mappingExpenses = expenses.map((expense): SavingEntryDto => ({
    _id: expense._id,
    // Es el proyecto por el que se han filtrado los gastos
    projectId: savingProject._id,
    category: expense.category ? { _id: expense.category._id, name: expense.category.name } : null,
    amount: -expense.realAmount,
    // Los gastos se crean siempre con fecha (el formulario y la importación la exigen)
    date: expense.transactionDate as Date,
    note: expense.description,
  }));

  savingEntries.push(...mappingExpenses);
  savingEntries.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

  return {
    _id: savingProject._id,
    amount: savingProject.amount,
    goal: savingProject.goal,
    name: savingProject.name,
    // Los proyectos anteriores al campo no lo tienen: cuentan como ahorro
    kind: savingProject.kind ?? 'saving',
    savingEntries: savingEntries,
  };
};
