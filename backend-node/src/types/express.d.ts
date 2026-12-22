// src/types/express.d.ts
import type { UserRole } from '../user/user';
declare global {
  namespace Express {
    interface Request {
      user?: {
        _id: string;
        // Nombre del usuario, solo para auditar: los datos se filtran por `_id`
        name: string;
        role: UserRole;
        email?: string;
      };
    }
  }
}

export {};
