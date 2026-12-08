import { Router } from 'express';
import { authMiddleware } from '../middlewares/authMiddleware';
import { validate } from '../validation/validate';
import * as controller from './savingEntryController';
import { createSavingEntrySchema } from './savingEntrySchema';

const router = Router();

router.post('/', authMiddleware, validate({ body: createSavingEntrySchema }), controller.create);

export default router;
