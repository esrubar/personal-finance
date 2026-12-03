import { createAuditable, omitAuditable, updateAuditable } from '../auditable/auditableService';
import { CategoryModel } from './categoryModel';
import { CategoryDocument } from './category';
import { HttpError } from '../utils/list/httpError';

export const createCategory = async (data: any, userName: string): Promise<CategoryDocument> => {
  const categoryData = {
    ...omitAuditable(data),
    auditable: createAuditable(userName),
  };
  return await CategoryModel.create(categoryData);
};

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

export const getCategoryById = async (id: string, userName: string): Promise<CategoryDocument> => {
  const category = await CategoryModel.findById(id);
  if (!category) {
    throw Error(`Category with id ${id} not found`);
  }
  if (category.auditable.createdBy != userName) {
    throw new Error('You dont have permission to use this category');
  }
  return category;
};

/** Busca una categoría y comprueba que sea del usuario. */
const findOwnCategory = async (id: string, userName: string) => {
  const category = await CategoryModel.findById(id);
  if (!category) throw new HttpError(404, 'La categoría no existe');
  if (category.auditable.createdBy !== userName) {
    throw new HttpError(403, 'No tienes permiso para modificar esta categoría');
  }
  return category;
};

export const updateCategory = async (id: string, data: any, userName: string) => {
  const category = await findOwnCategory(id, userName);

  // Campos de control: no se aceptan del cliente
  const { _id, auditable, ...changes } = data;
  Object.assign(category, changes);
  Object.assign(category.auditable, updateAuditable(category.auditable, userName));

  await category.save();
  return category;
};

export const deleteCategory = async (id: string, userName: string) => {
  const category = await findOwnCategory(id, userName);
  await category.deleteOne();
};
