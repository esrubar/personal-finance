import { Auditable } from './auditableModel';

export const createAuditable = (userName?: string): Auditable => {
  return new Auditable(userName);
};

/**
 * Copia de los datos del cliente sin `auditable` ni claves con punto como `auditable.createdBy`.
 * Mongoose aplica esas claves aunque el servidor ponga después su propio `auditable`.
 */
export const omitAuditable = (data: any): any =>
  Object.fromEntries(
    Object.entries(data).filter(([key]) => key !== 'auditable' && !key.startsWith('auditable.')),
  );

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
