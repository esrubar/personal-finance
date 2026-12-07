import { ClientSession, Types } from 'mongoose';
import { CategoryModel } from './categoryModel';
import { BadRequestError } from '../errors/errors';

const CATEGORY_NOT_FOUND = 'La categoría no existe';

/**
 * Categoría que llega en el cuerpo de la petición: `category._id` (lo que envía el frontend) o
 * `category` directamente como id. Se devuelve sin validar.
 */
export const readCategoryId = (data: { category?: unknown }): unknown => {
  const { category } = data;
  if (category && typeof category === 'object' && '_id' in category) return category._id;
  return category;
};

const isValidId = (id: unknown): id is string | Types.ObjectId =>
  (typeof id === 'string' || id instanceof Types.ObjectId) && Types.ObjectId.isValid(id);

/**
 * Comprueba que todas las categorías existen y son del usuario y devuelve sus ids como texto, en el
 * mismo orden; si no, lanza `BadRequestError`. El mensaje es el mismo si no existe o si es de otro
 * usuario, para no revelar qué ids existen.
 */
export const assertOwnCategories = async (
  ids: unknown[],
  userName: string,
  session: ClientSession | null = null,
): Promise<string[]> => {
  if (!ids.every(isValidId)) throw new BadRequestError(CATEGORY_NOT_FOUND);

  const validIds = ids.map((id) => id.toString());
  const uniqueIds = [...new Set(validIds)];
  if (uniqueIds.length === 0) return [];

  const owned = await CategoryModel.countDocuments({
    _id: { $in: uniqueIds },
    'auditable.createdBy': userName,
  }).session(session);
  if (owned !== uniqueIds.length) throw new BadRequestError(CATEGORY_NOT_FOUND);
  return validIds;
};

/** Versión de `assertOwnCategories` para una sola categoría. */
export const assertOwnCategory = async (
  id: unknown,
  userName: string,
  session: ClientSession | null = null,
): Promise<string> => (await assertOwnCategories([id], userName, session))[0];
