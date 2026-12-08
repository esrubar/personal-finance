import { createAuditable, updateAuditable } from '../auditable/auditableService';
import { CategoryBudgetDTO } from './categoryBudgetDTO';
import { CategoryModel } from '../category/categoryModel';
import { CategoryBudgetModel } from './categoryBudgetModel';
import { assertOwnCategory } from '../category/categoryOwnership';
import { ConflictError, ForbiddenError, NotFoundError } from '../errors/errors';
import { isDuplicateKeyError } from '../errors/mongoErrors';
import { CreateCategoryBudgetInput, UpdateCategoryBudgetInput } from './categoryBudgetSchema';

export const DUPLICATE_BUDGET_MESSAGE = 'Ya existe un presupuesto para esta categoría en ese mes';

/** Traduce el error del índice único (usuario, categoría, año, mes) a un 409 en español. */
export const toBudgetConflict = (err: unknown): unknown =>
  isDuplicateKeyError(err) ? new ConflictError(DUPLICATE_BUDGET_MESSAGE) : err;

/**
 * Crea un presupuesto con los campos ya validados por `createCategoryBudgetSchema`; la categoría
 * tiene que ser del usuario. Si ya hay uno para esa categoría y mes, lanza `ConflictError` (409).
 */
export const create = async (data: CreateCategoryBudgetInput, userName: string) => {
  await assertOwnCategory(data.categoryId, userName);
  try {
    return await CategoryBudgetModel.create({ ...data, auditable: createAuditable(userName) });
  } catch (err) {
    throw toBudgetConflict(err);
  }
};

/** Busca un presupuesto y comprueba que sea del usuario. */
const findOwnCategoryBudget = async (id: string, userName: string) => {
  const budget = await CategoryBudgetModel.findById(id);
  if (!budget) throw new NotFoundError('El presupuesto no existe');
  if (budget.auditable.createdBy !== userName) {
    throw new ForbiddenError('No tienes permiso para acceder a este presupuesto');
  }
  return budget;
};

/**
 * Actualiza un presupuesto propio con los campos ya validados por `updateCategoryBudgetSchema`,
 * que descarta los de control (`_id`, `auditable`...). Si cambia la categoría, tiene que ser del
 * usuario. Si el cambio choca con otro presupuesto de la misma categoría y mes, lanza
 * `ConflictError` (409).
 */
export const updateCategoryBudget = async (
  id: string,
  data: UpdateCategoryBudgetInput,
  userName: string,
) => {
  const budget = await findOwnCategoryBudget(id, userName);

  if (data.categoryId !== undefined) await assertOwnCategory(data.categoryId, userName);
  budget.set(data);
  Object.assign(budget.auditable, updateAuditable(budget.auditable, userName));

  try {
    return await budget.save();
  } catch (err) {
    throw toBudgetConflict(err);
  }
};

/** Borra un presupuesto propio. */
export const deleteCategoryBudget = async (id: string, userName: string) => {
  const budget = await findOwnCategoryBudget(id, userName);
  await budget.deleteOne();
};

/**
 * Presupuestos del usuario, del mes más reciente al más antiguo, con el nombre de su categoría.
 * `categoryId` se guarda como texto y `_id` de la categoría es un ObjectId: se comparan ambos como
 * texto. Si la categoría ya no existe o no es del usuario, `categoryName` queda sin definir.
 */
export const getAll = async (userName: string): Promise<CategoryBudgetDTO[]> => {
  const categoryBudgets = await CategoryBudgetModel.find({ 'auditable.createdBy': userName })
    .sort({ year: -1, month: -1 })
    .lean();
  if (categoryBudgets.length === 0) return [];

  const categories = await CategoryModel.find({
    _id: { $in: categoryBudgets.map((x) => x.categoryId) },
    'auditable.createdBy': userName,
  })
    .select('name')
    .lean();
  const namesById = new Map(categories.map((c) => [c._id.toString(), c.name]));

  return categoryBudgets.map((x) => ({
    _id: x._id.toString(),
    categoryId: x.categoryId.toString(),
    month: x.month,
    year: x.year,
    budgetAmount: x.budgetAmount,
    categoryName: namesById.get(x.categoryId.toString()),
  }));
};
