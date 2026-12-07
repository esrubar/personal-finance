import path from 'path';
import { NextFunction, Request, Response } from 'express';
import multer, { FileFilterCallback, MulterError } from 'multer';
import { BadRequestError } from '../errors/errors';

export const MAX_IMPORT_FILE_SIZE_MB = 5;
export const MAX_IMPORT_FILE_SIZE = MAX_IMPORT_FILE_SIZE_MB * 1024 * 1024;
export const ALLOWED_IMPORT_EXTENSIONS = ['.xlsx', '.xls'];

/** Mensajes en español para los errores de multer que puede provocar el cliente. */
const multerErrorMessages: Partial<Record<MulterError['code'], string>> = {
  LIMIT_FILE_SIZE: `El archivo supera el tamaño máximo de ${MAX_IMPORT_FILE_SIZE_MB} MB`,
  LIMIT_FILE_COUNT: 'Solo se puede subir un archivo',
  LIMIT_UNEXPECTED_FILE: 'Solo se puede subir un archivo en el campo "file"',
};

/**
 * Acepta solo hojas de cálculo de Excel. Se comprueba la extensión y no el tipo MIME, porque el
 * que envía el navegador varía según el sistema operativo.
 */
const fileFilter = (_req: Request, file: Express.Multer.File, cb: FileFilterCallback) => {
  const extension = path.extname(file.originalname).toLowerCase();
  if (!ALLOWED_IMPORT_EXTENSIONS.includes(extension)) {
    cb(
      new BadRequestError(
        `Tipo de archivo no permitido. Formatos aceptados: ${ALLOWED_IMPORT_EXTENSIONS.join(', ')}`,
      ),
    );
    return;
  }
  cb(null, true);
};

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_IMPORT_FILE_SIZE, files: 1, fields: 0 },
  fileFilter,
}).single('file');

/**
 * Recibe el archivo del extracto en `req.file`. Los errores de multer (tamaño, número de
 * archivos...) se convierten en `BadRequestError` para que `errorMiddleware` responda 400.
 */
export const uploadImportFile = (req: Request, res: Response, next: NextFunction) => {
  upload(req, res, (err: unknown) => {
    if (err instanceof MulterError) {
      next(
        new BadRequestError(multerErrorMessages[err.code] ?? 'La subida del archivo no es válida'),
      );
      return;
    }
    next(err);
  });
};
