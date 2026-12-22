import { ClientSession } from 'mongoose';
import { BadRequestError } from '../errors/errors';
import { TagModel } from './tagModel';
import { CurrentUser } from '../user/user';

/**
 * Comprueba que todos los tags existen y son del usuario; si no, lanza `BadRequestError`. Los ids ya
 * vienen validados por `tagIdsField`. El mensaje es el mismo si no existe o si es de otro usuario,
 * para no revelar qué ids existen.
 */
export const assertOwnTags = async (
  ids: string[],
  user: CurrentUser,
  session: ClientSession | null = null,
): Promise<void> => {
  const uniqueIds = [...new Set(ids)];
  if (uniqueIds.length === 0) return;

  const owned = await TagModel.countDocuments({
    _id: { $in: uniqueIds },
    userId: user._id,
  }).session(session);
  if (owned !== uniqueIds.length) throw new BadRequestError('El tag no existe');
};
