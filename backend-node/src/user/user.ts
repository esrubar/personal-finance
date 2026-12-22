// Domain Interface
import { HydratedDocument, Types } from 'mongoose';

export enum UserRole {
  ADMIN = 'admin',
  USER = 'user',
}

export interface User {
  name: string;
  password: string;
  role: UserRole;
  auditable: {
    createdAt: Date;
    updatedAt: Date;
    createdBy: string;
    updatedBy: string;
  };
}

export interface UserAuthProjection {
  _id: Types.ObjectId;
  name: string;
  password: string;
  role: UserRole;
}

export interface MinimalUser {
  _id: string;
  name: string;
  role: UserRole;
}

/** Usuario de la sesión: `_id` identifica al dueño de los datos y `name` se usa para auditarlos. */
export interface CurrentUser {
  _id: Types.ObjectId;
  name: string;
}

export type UserDocument = HydratedDocument<User>;
