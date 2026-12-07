import { Router } from 'express';
import * as importTransactionController from './importTransactionController';
import { uploadImportFile } from './importTransactionUpload';
import { authMiddleware } from '../middlewares/authMiddleware';

const router = Router();

router.post('/', authMiddleware, uploadImportFile, importTransactionController.importTransactions);

export default router;
