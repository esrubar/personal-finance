import { afterEach, describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import * as XLSX from 'xlsx';
import app from '../src/app';
import { MAX_IMPORT_FILE_SIZE } from '../src/importTransaction/importTransactionUpload';
import { CategoryModel } from '../src/category/categoryModel';
import {
  authCookie,
  createCategory,
  createExpenseDoc,
  createIncomeDoc,
  day,
  OTHER_USER,
} from './helpers';

const URL = '/api/import-transactions';

const buildXlsx = (rows: unknown[][]): Buffer => {
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet(rows), 'Movimientos');
  return XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' });
};

const validFile = () =>
  buildXlsx([
    ['Fecha', 'Concepto', 'Importe'],
    ['01/02/2024', 'Supermercado', '-25,50'],
  ]);

const post = () => request(app).post(URL).set('Cookie', authCookie());

describe('POST /api/import-transactions', () => {
  afterEach(() => void vi.restoreAllMocks());

  it('devuelve los movimientos de un .xlsx válido', async () => {
    const res = await post().attach('file', validFile(), 'extracto.xlsx');

    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(1);
    expect(res.body[0]).toMatchObject({
      date: '01/02/2024',
      description: 'Supermercado',
      amount: 25.5,
      type: 'expense',
    });
  });

  it('acepta la extensión en mayúsculas', async () => {
    const res = await post().attach('file', validFile(), 'EXTRACTO.XLSX');

    expect(res.status).toBe(200);
  });

  it('responde 401 sin sesión', async () => {
    const res = await request(app).post(URL).attach('file', validFile(), 'extracto.xlsx');

    expect(res.status).toBe(401);
  });

  it('responde 400 si no se envía archivo', async () => {
    const res = await post();

    expect(res.status).toBe(400);
    expect(res.body).toEqual({ message: 'Archivo no encontrado' });
  });

  it('responde 400 si el archivo supera el tamaño máximo', async () => {
    const res = await post().attach(
      'file',
      Buffer.alloc(MAX_IMPORT_FILE_SIZE + 1),
      'extracto.xlsx',
    );

    expect(res.status).toBe(400);
    expect(res.body).toEqual({ message: 'El archivo supera el tamaño máximo de 5 MB' });
  });

  it.each(['extracto.csv', 'extracto.txt', 'extracto.exe', 'extracto'])(
    'responde 400 con un tipo de archivo no permitido (%s)',
    async (filename) => {
      const res = await post().attach('file', validFile(), filename);

      expect(res.status).toBe(400);
      expect(res.body).toEqual({
        message: 'Tipo de archivo no permitido. Formatos aceptados: .xlsx, .xls',
      });
    },
  );

  it('responde 400 si se envía más de un archivo', async () => {
    const res = await post()
      .attach('file', validFile(), 'uno.xlsx')
      .attach('file', validFile(), 'dos.xlsx');

    expect(res.status).toBe(400);
    expect(res.body.message).toEqual(expect.any(String));
  });

  it('responde 400 si el archivo va en otro campo', async () => {
    const res = await post().attach('otro', validFile(), 'extracto.xlsx');

    expect(res.status).toBe(400);
    expect(res.body).toEqual({ message: 'Solo se puede subir un archivo en el campo "file"' });
  });

  it('responde 400 con un mensaje genérico si el archivo no se puede leer', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    // Firma de ZIP (como un .xlsx) seguida de basura
    const corrupt = Buffer.concat([Buffer.from([0x50, 0x4b, 0x03, 0x04]), Buffer.alloc(100, 1)]);

    const res = await post().attach('file', corrupt, 'extracto.xlsx');

    expect(res.status).toBe(400);
    expect(res.body).toEqual({ message: 'No se pudo leer el archivo' });
  });

  describe('comparación con los movimientos guardados', () => {
    const upload = async () => {
      const res = await post().attach('file', validFile(), 'extracto.xlsx');
      expect(res.status).toBe(200);
      return res.body[0];
    };

    it('marca la fila ya guardada y sugiere su categoría', async () => {
      const category = await createCategory();
      const expense = await createExpenseDoc({
        amount: 25.5,
        category: category._id,
        transactionDate: day('2024-02-01'),
        description: 'Supermercado',
      });

      expect(await upload()).toMatchObject({
        duplicate: {
          level: 'probable',
          movement: {
            _id: expense._id.toString(),
            description: 'Supermercado',
            transactionDate: '2024-02-01T00:00:00.000Z',
          },
        },
        suggestedCategoryId: category._id.toString(),
      });
    });

    it('compara los ingresos del extracto con los ingresos guardados', async () => {
      const category = await createCategory('Nómina');
      const income = await createIncomeDoc({
        amount: 1500,
        category: category._id,
        transactionDate: day('2024-02-02'),
        description: 'Nómina',
      });
      const file = buildXlsx([['02/02/2024', 'Nómina febrero', '1.500,00']]);

      const res = await post().attach('file', file, 'extracto.xlsx');

      expect(res.body[0]).toMatchObject({
        type: 'income',
        duplicate: { level: 'probable', movement: { _id: income._id.toString() } },
        suggestedCategoryId: category._id.toString(),
      });
    });

    it('usa el movimiento más reciente aunque se guardara antes', async () => {
      const recent = await createCategory('Casa');
      const old = await createCategory('Comida');
      const expense = { amount: 10, description: 'Supermercado' };
      await createExpenseDoc({
        ...expense,
        category: recent._id,
        transactionDate: day('2024-01-20'),
      });
      await createExpenseDoc({ ...expense, category: old._id, transactionDate: day('2024-01-05') });

      expect((await upload()).suggestedCategoryId).toBe(recent._id.toString());
    });

    it('sin movimientos parecidos no marca ni sugiere nada', async () => {
      expect(await upload()).toMatchObject({ duplicate: null, suggestedCategoryId: null });
    });

    it('no usa los movimientos de otro usuario', async () => {
      const category = await createCategory('Comida', OTHER_USER);
      await createExpenseDoc({
        amount: 25.5,
        category: category._id,
        transactionDate: day('2024-02-01'),
        description: 'Supermercado',
        userName: OTHER_USER,
      });

      expect(await upload()).toMatchObject({ duplicate: null, suggestedCategoryId: null });
    });

    it('no sugiere una categoría desactivada', async () => {
      const category = await createCategory();
      await CategoryModel.updateOne({ _id: category._id }, { isEnabled: false });
      await createExpenseDoc({
        amount: 10,
        category: category._id,
        transactionDate: day('2024-01-01'),
        description: 'Supermercado',
      });

      expect((await upload()).suggestedCategoryId).toBeNull();
    });
  });
});
