import { Router } from 'express';
import * as controller from './tagController';
import { authMiddleware } from '../middlewares/authMiddleware';
import { validate } from '../validation/validate';
import { idParams } from '../validation/common';
import { convertCategorySchema, createTagSchema, updateTagSchema } from './tagSchema';

const router = Router();

router.post('/', authMiddleware, validate({ body: createTagSchema }), controller.create);
router.post(
  '/from-category',
  authMiddleware,
  validate({ body: convertCategorySchema }),
  controller.createFromCategory,
);
router.get('/', authMiddleware, controller.getAll);
router.get('/:id', authMiddleware, validate({ params: idParams }), controller.getById);
router.get('/:id/summary', authMiddleware, validate({ params: idParams }), controller.getSummary);
router.put(
  '/:id',
  authMiddleware,
  validate({ params: idParams, body: updateTagSchema }),
  controller.update,
);
router.delete('/:id', authMiddleware, validate({ params: idParams }), controller.remove);

export default router;
