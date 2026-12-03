import { Router } from 'express';
import * as controller from './authController';
import { authMiddleware } from '../middlewares/authMiddleware';

const router = Router();

router.get('/me', authMiddleware, controller.getMe);

/** Rutas de sesión: se montan en la raíz, sin el prefijo `/api/auth`. */
export const sessionRoutes = Router();

sessionRoutes.post('/login', controller.login);
sessionRoutes.post('/register', controller.register);
sessionRoutes.post('/logout', controller.logout);
sessionRoutes.post('/protected', authMiddleware, controller.checkProtected);

export default router;
