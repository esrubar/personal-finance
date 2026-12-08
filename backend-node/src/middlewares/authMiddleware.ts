// src/middlewares/authMiddleware.ts
import { Request, Response, NextFunction } from 'express';
import jwt, { VerifyErrors, JwtPayload } from 'jsonwebtoken';
import { UserRole } from '../user/user.js';
import { UnauthorizedError } from '../errors/errors';

// Interfaz para extender el payload si guardas datos personalizados (ej. 'role')
export interface CustomJwtPayload extends JwtPayload {
  _id: string;
  name: string;
  role: UserRole;
}

/**
 * Nombre del usuario de la sesión, con el que se filtran y auditan sus datos. Solo se usa en rutas
 * que van detrás de `authMiddleware`; si no hay sesión, responde 401.
 */
export const getUserName = (req: Pick<Request, 'user'>): string => {
  if (!req.user) throw new UnauthorizedError('Token de acceso no proporcionado');
  return req.user.name;
};

export const authMiddleware = (req: Request, res: Response, next: NextFunction) => {
  const token = req.cookies?.access_token;

  if (!token) {
    return res.status(401).json({ message: 'Token de acceso no proporcionado' });
  }

  const secret = process.env.JWT_SECRET;
  if (!secret) {
    throw new Error('JWT_SECRET no está configurado en las variables de entorno');
  }

  // Tipamos 'err' como VerifyErrors | null y 'decoded' como CustomJwtPayload | undefined
  jwt.verify(
    token,
    secret,
    (err: VerifyErrors | null, decoded: string | JwtPayload | undefined) => {
      if (err || !decoded) {
        return res.status(401).json({ message: 'Token inválido o expirado' });
      }

      // Guardamos la información decodificada
      req.user = decoded as CustomJwtPayload;
      next();
    },
  );
};
