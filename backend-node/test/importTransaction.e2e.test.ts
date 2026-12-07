import { afterEach, describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import * as XLSX from 'xlsx';
import app from '../src/app';
import { MAX_IMPORT_FILE_SIZE } from '../src/importTransaction/importTransactionUpload';
import { authCookie } from './helpers';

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
});
