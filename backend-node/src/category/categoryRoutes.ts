import { Router } from 'express';
import * as controller from './categoryController';
import { authMiddleware } from '../middlewares/authMiddleware';
import { validate } from '../validation/validate';
import { idParams } from '../validation/common';
import { createCategorySchema, updateCategorySchema } from './categorySchema';

const router = Router();

router.post('/', authMiddleware, validate({ body: createCategorySchema }), controller.create);
router.get('/', authMiddleware, controller.getAll);
router.get('/enabled', authMiddleware, controller.getEnabled);
router.get('/:id', authMiddleware, validate({ params: idParams }), controller.getById);
router.put(
  '/:id',
  authMiddleware,
  validate({ params: idParams, body: updateCategorySchema }),
  controller.update,
);
router.delete('/:id', authMiddleware, validate({ params: idParams }), controller.remove);

export default router;
