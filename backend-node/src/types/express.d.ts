// src/types/express.d.ts
import type { UserRole } from '../user/user';
declare global {
  namespace Express {
    interface Request {
      user?: {
        _id: string;
        // Nombre del usuario: con él se filtran y se auditan los datos (va en el JWT)
        name: string;
        role: UserRole;
        email?: string;
      };
    }
  }
}

export {};
