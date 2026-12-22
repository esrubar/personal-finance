import { ClientSession, Types } from 'mongoose';
import { SavingProjectModel } from './savingProjectModel';
import { CurrentUser } from '../user/user';

/** Redondea a céntimos, para no acumular decimales de coma flotante en los saldos. */
export const roundToCents = (value: number) => Math.round((value + Number.EPSILON) * 100) / 100;

/**
 * Suma `delta` (negativo para restar) al saldo de un proyecto del usuario, dentro de la
 * transacción de quien llama. Devuelve `false` si el proyecto no existe o es de otro usuario.
 */
export const adjustProjectBalance = async (
  projectId: Types.ObjectId | string,
  delta: number,
  user: CurrentUser,
  session: ClientSession,
): Promise<boolean> => {
  const result = await SavingProjectModel.updateOne(
    { _id: projectId, userId: user._id },
    [{ $set: { amount: { $round: [{ $add: ['$amount', delta] }, 2] } } }],
    { session, updatePipeline: true },
  );
  return result.matchedCount > 0;
};
