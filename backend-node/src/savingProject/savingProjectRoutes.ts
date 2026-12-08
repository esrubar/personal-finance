import { Router } from 'express';
import * as controller from './savingProjectController';
import { authMiddleware } from '../middlewares/authMiddleware';
import { validate } from '../validation/validate';
import { idParams } from '../validation/common';
import { createSavingProjectSchema, updateSavingProjectSchema } from './savingProjectSchema';

const router = Router();

router.post('/', authMiddleware, validate({ body: createSavingProjectSchema }), controller.create);
router.get('/', authMiddleware, controller.getAll);
router.get('/:id', authMiddleware, validate({ params: idParams }), controller.getById);
router.put(
  '/:id',
  authMiddleware,
  validate({ params: idParams, body: updateSavingProjectSchema }),
  controller.update,
);
router.delete('/:id', authMiddleware, validate({ params: idParams }), controller.remove);
router.get('/:id/entries', authMiddleware, validate({ params: idParams }), controller.getDetails);

export default router;
