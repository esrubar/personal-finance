// routes/import.routes.ts
import { Router } from 'express';
import multer from 'multer';
import * as importTransactionController from './importTransactionController';
import { authMiddleware } from '../middlewares/authMiddleware';

const router = Router();

const upload = multer({ storage: multer.memoryStorage() });

router.post(
  '/',
  authMiddleware,
  upload.single('file'),
  importTransactionController.importTransactions,
);

export default router;
