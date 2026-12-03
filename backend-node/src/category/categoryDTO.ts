import { AuditableDTO } from '../auditable/auditableDTO';

export interface CategoryDTO {
  _id: string;
  name: string;
  auditable: AuditableDTO;
}

export enum CategoryType {
  INCOME = 'income',
  EXPENSE = 'expense',
}
