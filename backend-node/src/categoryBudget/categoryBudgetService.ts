import { createAuditable } from '../auditable/auditableService';
import { CategoryBudgetDTO } from './categoryBudgetDTO';
import { CategoryModel } from '../category/categoryModel';
import { CategoryBudgetModel } from './categoryBudgetModel';
import { assertOwnCategory } from '../category/categoryOwnership';

/** Crea un presupuesto con los campos permitidos; la categoría tiene que ser del usuario. */
export const create = async (data: any, userName: string) => {
  const categoryId = await assertOwnCategory(data.categoryId, userName);
  return await CategoryBudgetModel.create({
    categoryId,
    month: data.month,
    year: data.year,
    budgetAmount: data.budgetAmount,
    auditable: createAuditable(userName),
  });
};

export const getAll = async (userName: string): Promise<CategoryBudgetDTO[]> => {
  let categoryBudgets = await CategoryBudgetModel.find({
    'auditable.createdBy': userName,
  })
    .sort({ year: -1, month: -1 })
    .lean();
  let categories = await CategoryModel.find({
    _id: { $in: categoryBudgets.map((x) => x.categoryId) },
    'auditable.createdBy': userName,
  });

  if (!categoryBudgets || categoryBudgets.length === 0) {
    return [];
  }

  return categoryBudgets.map((x) => {
    const category = categories.find((c) => c._id.toString() === x.categoryId);
    return {
      _id: x._id.toString(),
      categoryId: x.categoryId.toString(),
      month: x.month,
      year: x.year,
      budgetAmount: x.budgetAmount,
      categoryName: category ? category.name : undefined,
    };
  });
};
