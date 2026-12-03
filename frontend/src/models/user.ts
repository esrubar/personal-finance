import type { Auditable } from './auditable';

export interface User {
  _id: string;
  name: string;
  auditable: Auditable;
  role: 'admin' | 'user';
}

export interface MinimalUser {
  _id: string;
  name: string;
  role: 'admin' | 'user';
}
