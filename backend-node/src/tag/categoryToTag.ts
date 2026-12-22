import mongoose from 'mongoose';
import { ownedBy, getAuditableUpdateFields } from '../auditable/auditableService';
import { CategoryModel } from '../category/categoryModel';
import { assertOwnCategories } from '../category/categoryOwnership';
import { CategoryBudgetModel } from '../categoryBudget/categoryBudgetModel';
import { BadRequestError } from '../errors/errors';
import { ExpenseModel } from '../expense/expenseModel';
import { IncomeModel } from '../income/incomeModel';
import { TagDocument, toTagNameKey } from './tag';
import { TagModel } from './tagModel';
import { ConvertCategoryInput } from './tagSchema';
import { CurrentUser } from '../user/user';

export interface ConvertCategoryResult {
  tag: TagDocument;
  /** Gastos e ingresos que han cambiado de categoría. */
  expenses: number;
  incomes: number;
  /** Presupuestos que conserva la categoría antigua; mientras los tenga no se puede borrar. */
  budgets: number;
}

/**
 * Convierte una categoría de un solo uso ("Boda Marta") en un tag: pone el tag a todos sus
 * movimientos, los pasa a la categoría común (`targetCategoryId`, p. ej. "Bodas") y la desactiva.
 * Si ya hay un tag con ese nombre lo reutiliza. No borra nada ni toca los presupuestos. O se hace
 * todo o no se cambia nada.
 */
export const convertCategoryToTag = async (
  { categoryId, targetCategoryId, name }: ConvertCategoryInput,
  user: CurrentUser,
): Promise<ConvertCategoryResult> =>
  mongoose.connection.transaction(async (session) => {
    if (categoryId.toLowerCase() === targetCategoryId.toLowerCase()) {
      throw new BadRequestError('Elige una categoría distinta de la que vas a convertir');
    }
    await assertOwnCategories([categoryId, targetCategoryId], user, session);
    const source = await CategoryModel.findById(categoryId).session(session).orFail();
    const target = await CategoryModel.findById(targetCategoryId).session(session).orFail();
    // Las categorías antiguas pueden no tener tipo: valen para cualquiera
    if (source.type && target.type && source.type !== target.type) {
      throw new BadRequestError('Las dos categorías deben ser del mismo tipo');
    }

    const nameKey = toTagNameKey(name);
    const owner = { userId: user._id };
    const existingTag = await TagModel.findOne({ ...owner, nameKey }).session(session);
    const tag =
      existingTag ??
      (
        await TagModel.create([{ name, nameKey, ...ownedBy(user) }], {
          session,
        })
      )[0];

    const filter = { ...owner, category: source._id };
    const changes = {
      $set: { category: target._id, ...getAuditableUpdateFields(user.name) },
      $addToSet: { tagIds: tag._id },
    };
    // En serie: comparten sesión
    const expenses = await ExpenseModel.updateMany(filter, changes, { session });
    const incomes = await IncomeModel.updateMany(filter, changes, { session });
    await CategoryModel.updateOne(
      { _id: source._id },
      { $set: { isEnabled: false, ...getAuditableUpdateFields(user.name) } },
      { session },
    );
    // En los presupuestos `categoryId` se guarda como texto
    const budgets = await CategoryBudgetModel.countDocuments({
      ...owner,
      categoryId: source._id.toString(),
    }).session(session);

    return { tag, expenses: expenses.modifiedCount, incomes: incomes.modifiedCount, budgets };
  });
