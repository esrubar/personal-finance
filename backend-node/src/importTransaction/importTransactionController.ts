import { Request, Response } from 'express';
import * as importTransactionService from './importTransactionService';
import { BadRequestError } from '../errors/errors';
import { getCurrentUser } from '../middlewares/authMiddleware';

export const importTransactions = async (req: Request, res: Response) => {
  const buffer = req.file?.buffer;
  if (!buffer) {
    throw new BadRequestError('Archivo no encontrado');
  }

  let transactions;
  try {
    transactions = importTransactionService.extractValidTransactionsFromExcel(buffer);
  } catch (error) {
    // El detalle solo va al log: al cliente se le da un mensaje genérico
    console.error('Error al importar transacciones:', error);
    throw new BadRequestError('No se pudo leer el archivo');
  }
  res.json(
    await importTransactionService.matchWithSavedMovements(transactions, getCurrentUser(req)),
  );
};
