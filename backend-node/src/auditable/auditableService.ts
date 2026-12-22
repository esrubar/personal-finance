import { Types } from 'mongoose';
import { CurrentUser } from '../user/user';
import { Auditable } from './auditableModel';

export const createAuditable = (userName?: string): Auditable => {
  return new Auditable(userName);
};

export const updateAuditable = (existingAuditable: Auditable, userName?: string) => {
  return {
    updatedBy: userName ?? 'admin',
    updatedAt: new Date(),
  };
};

export const getAuditableUpdateFields = (userName?: string) => {
  return {
    'auditable.updatedAt': new Date(),
    'auditable.updatedBy': userName ?? 'admin',
  };
};

/** Campos de todo documento nuevo de un usuario: su dueño (`userId`) y la auditoría. */
export const ownedBy = (user: CurrentUser) => ({
  userId: user._id,
  auditable: createAuditable(user.name),
});

/**
 * Indica si un documento es del usuario. Uno sin `userId` (anterior a la migración) no es de nadie:
 * se trata como ajeno en vez de fallar.
 */
export const isOwnedBy = (doc: { userId?: Types.ObjectId | null }, user: CurrentUser): boolean =>
  doc.userId?.equals(user._id) ?? false;
