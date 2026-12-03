import jwt from 'jsonwebtoken';
import { MinimalUser } from '../user/user';

/** Firma el JWT de sesión que después valida `authMiddleware`. */
export const createAccessToken = (user: MinimalUser): string =>
  jwt.sign({ _id: user._id, name: user.name, role: user.role }, process.env.JWT_SECRET ?? '', {
    expiresIn: '7d',
  });
