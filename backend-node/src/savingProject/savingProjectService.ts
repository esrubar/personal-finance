import { createAuditable, omitAuditable, updateAuditable } from '../auditable/auditableService';
import { SavingProjectModel } from './savingProjectModel';
import { SavingEntryModel } from '../savingEntry/savingEntryModel';
import { SavingProjectWithEntries } from './savingProject';
import { ExpenseModel } from '../expense/expenseModel';
import { SavingEntryDto } from '../savingEntry/savingEntry';
import { ConflictError, ForbiddenError, NotFoundError } from '../errors/errors';
import { describeCounts } from '../utils/countSummary';

export const createSavingProject = async (data: any, userName: string) => {
  const savingProjectData = {
    ...omitAuditable(data),
    auditable: createAuditable(userName),
  };
  return await SavingProjectModel.create(savingProjectData);
};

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

export const updateSavingProject = async (id: string, data: any, userName: string) => {
  const savingProject = await findOwnSavingProject(id, userName);

  // Campos de control: no se aceptan del cliente
  const { _id, auditable, ...changes } = data;
  Object.assign(savingProject, changes);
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
    .populate('category', 'name')
    .sort({ transactionDate: -1 })
    .lean();

  const mappingExpenses = expenses.map((expense: any) => ({
    _id: expense._id,
    projectId: expense.projectId,
    category: expense.category ? { _id: expense.category._id, name: expense.category.name } : null,
    amount: -expense.realAmount,
    date: expense.transactionDate,
    note: expense.description,
  }));

  savingEntries.push(...mappingExpenses);
  savingEntries.sort((a: any, b: any) => new Date(b.date).getTime() - new Date(a.date).getTime());

  return {
    _id: savingProject._id,
    amount: savingProject.amount,
    goal: savingProject.goal,
    name: savingProject.name,
    savingEntries: savingEntries,
  };
};
