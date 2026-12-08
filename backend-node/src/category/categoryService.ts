import { createAuditable, updateAuditable } from '../auditable/auditableService';
import { CategoryModel } from './categoryModel';
import { CategoryDocument } from './category';
import { ConflictError, ForbiddenError, NotFoundError } from '../errors/errors';
import { ExpenseModel } from '../expense/expenseModel';
import { IncomeModel } from '../income/incomeModel';
import { CategoryBudgetModel } from '../categoryBudget/categoryBudgetModel';
import { describeCounts } from '../utils/countSummary';
import { CreateCategoryInput, UpdateCategoryInput } from './categorySchema';

/** Crea una categoría con los campos ya validados por `createCategorySchema`. */
export const createCategory = async (
  data: CreateCategoryInput,
  userName: string,
): Promise<CategoryDocument> =>
  CategoryModel.create({ ...data, auditable: createAuditable(userName) });

export const getCategories = async (userName: string): Promise<CategoryDocument[]> => {
  return CategoryModel.find({
    'auditable.createdBy': userName,
  }).sort({ name: 1 });
};

export const getEnabledCategories = async (userName: string): Promise<CategoryDocument[]> => {
  return CategoryModel.find({
    'auditable.createdBy': userName,
    isEnabled: true,
  }).sort({ name: 1 });
};

/** Busca una categoría y comprueba que sea del usuario. */
const findOwnCategory = async (id: string, userName: string) => {
  const category = await CategoryModel.findById(id);
  if (!category) throw new NotFoundError('La categoría no existe');
  if (category.auditable.createdBy !== userName) {
    throw new ForbiddenError('No tienes permiso para acceder a esta categoría');
  }
  return category;
};

export const getCategoryById = async (id: string, userName: string): Promise<CategoryDocument> =>
  findOwnCategory(id, userName);

/**
 * Actualiza una categoría propia con los campos ya validados por `updateCategorySchema`, que
 * descarta los de control (`_id`, `auditable`...).
 */
export const updateCategory = async (id: string, data: UpdateCategoryInput, userName: string) => {
  const category = await findOwnCategory(id, userName);

  category.set(data);
  Object.assign(category.auditable, updateAuditable(category.auditable, userName));

  await category.save();
  return category;
};

/**
 * Borra una categoría propia. Si algún gasto, ingreso o presupuesto del usuario la usa, no la
 * borra y responde 409: se dejarían movimientos huérfanos. En su lugar hay que desactivarla.
 */
export const deleteCategory = async (id: string, userName: string) => {
  const category = await findOwnCategory(id, userName);

  const owner = { 'auditable.createdBy': userName };
  const [expenses, incomes, budgets] = await Promise.all([
    ExpenseModel.countDocuments({ ...owner, category: category._id }),
    IncomeModel.countDocuments({ ...owner, category: category._id }),
    // En los presupuestos `categoryId` se guarda como texto
    CategoryBudgetModel.countDocuments({ ...owner, categoryId: category._id.toString() }),
  ]);
  const usage = describeCounts([
    { count: expenses, singular: 'gasto', plural: 'gastos' },
    { count: incomes, singular: 'ingreso', plural: 'ingresos' },
    { count: budgets, singular: 'presupuesto', plural: 'presupuestos' },
  ]);
  if (usage) {
    throw new ConflictError(`La categoría tiene ${usage}; desactívala en lugar de borrarla`);
  }

  await category.deleteOne();
};
