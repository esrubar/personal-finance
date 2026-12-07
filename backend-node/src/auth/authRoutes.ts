import { Router } from 'express';
import * as controller from './authController';
import { authMiddleware } from '../middlewares/authMiddleware';
import { loginRateLimit, registerRateLimit } from '../middlewares/rateLimit';

const router = Router();

router.get('/me', authMiddleware, controller.getMe);

/** Rutas de sesión: se montan en la raíz, sin el prefijo `/api/auth`. */
export const sessionRoutes = Router();

sessionRoutes.post('/login', loginRateLimit, controller.login);
sessionRoutes.post('/register', registerRateLimit, controller.register);
sessionRoutes.post('/logout', controller.logout);

export default router;
