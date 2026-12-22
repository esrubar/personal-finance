import { ClientSession, Types } from 'mongoose';
import { CategoryModel } from './categoryModel';
import { BadRequestError } from '../errors/errors';
import { CurrentUser } from '../user/user';

const CATEGORY_NOT_FOUND = 'La categoría no existe';

const isValidId = (id: unknown): id is string | Types.ObjectId =>
  (typeof id === 'string' || id instanceof Types.ObjectId) && Types.ObjectId.isValid(id);

/**
 * Comprueba que todas las categorías existen y son del usuario y devuelve sus ids como texto, en el
 * mismo orden; si no, lanza `BadRequestError`. El mensaje es el mismo si no existe o si es de otro
 * usuario, para no revelar qué ids existen.
 */
export const assertOwnCategories = async (
  ids: unknown[],
  user: CurrentUser,
  session: ClientSession | null = null,
): Promise<string[]> => {
  if (!ids.every(isValidId)) throw new BadRequestError(CATEGORY_NOT_FOUND);

  const validIds = ids.map((id) => id.toString());
  const uniqueIds = [...new Set(validIds)];
  if (uniqueIds.length === 0) return [];

  const owned = await CategoryModel.countDocuments({
    _id: { $in: uniqueIds },
    userId: user._id,
  }).session(session);
  if (owned !== uniqueIds.length) throw new BadRequestError(CATEGORY_NOT_FOUND);
  return validIds;
};

/** Versión de `assertOwnCategories` para una sola categoría. */
export const assertOwnCategory = async (
  id: unknown,
  user: CurrentUser,
  session: ClientSession | null = null,
): Promise<string> => (await assertOwnCategories([id], user, session))[0];
