import { describe, expect, it } from 'vitest';
import * as XLSX from 'xlsx';
import {
  extractValidTransactionsFromExcel,
  formatExcelDate,
  parseAmount,
  parseRowToTransaction,
} from './importTransactionService';

describe('parseAmount', () => {
  it.each([
    ['1.093,06', 1093.06],
    ['1,093.06', 1093.06],
    ['1.234.567,89', 1234567.89],
    ['-500.00', -500],
    ['12,50', 12.5],
    ['1,000', 1000],
    ['1.000', 1000],
    ['25 €', 25],
    ['-45,30', -45.3],
  ])('"%s" → %d', (input, expected) => {
    expect(parseAmount(input)).toBe(expected);
  });

  it.each(['abc', 'EUR', '', '12/03/2024'])('devuelve null para "%s"', (input) => {
    expect(parseAmount(input)).toBeNull();
  });
});

describe('formatExcelDate', () => {
  it('mantiene una cadena DD/MM/YYYY', () => {
    expect(formatExcelDate(' 05/03/2024 ')).toBe('05/03/2024');
  });

  it('convierte un número serial de Excel', () => {
    expect(formatExcelDate(45292)).toBe('01/01/2024');
  });

  it('convierte un Date', () => {
    expect(formatExcelDate(new Date(2024, 2, 5))).toBe('05/03/2024');
  });

  it.each([null, undefined, '2024-03-05', 'hola', new Date('invalid')])(
    'devuelve null para %s',
    (input) => {
      expect(formatExcelDate(input)).toBeNull();
    },
  );
});

describe('parseRowToTransaction', () => {
  it('detecta fecha, importe, divisa y descripción en cualquier orden', () => {
    const tx = parseRowToTransaction(['Mercadona', '05/03/2024', 'Compra', '-45,30', 'EUR']);

    expect(tx).toMatchObject({
      date: '05/03/2024',
      description: 'Mercadona Compra',
      amount: 45.3,
      currency: 'EUR',
      type: 'expense',
    });
    expect(tx.tempId).toEqual(expect.any(String));
  });

  it('marca como ingreso los importes positivos', () => {
    const tx = parseRowToTransaction(['06/03/2024', 'Nómina', '1.500,00']);

    expect(tx.type).toBe('income');
    expect(tx.amount).toBe(1500);
  });

  it('deja type y amount a null si no hay importe', () => {
    const tx = parseRowToTransaction(['06/03/2024', 'Sin importe', null]);

    expect(tx.type).toBeNull();
    expect(tx.amount).toBeNull();
  });
});

describe('extractValidTransactionsFromExcel', () => {
  const buildXlsx = (rows: unknown[][]): Buffer => {
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet(rows), 'Movimientos');
    return XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' });
  };

  it('salta las cabeceras y parsea los movimientos', () => {
    const buffer = buildXlsx([
      ['Extracto de cuenta'],
      ['Fecha', 'Concepto', 'Importe', 'Divisa'],
      ['05/03/2024', 'Mercadona', '-45,30', 'EUR'],
      ['06/03/2024', 'Nómina', '1.500,00', 'EUR'],
    ]);

    const result = extractValidTransactionsFromExcel(buffer);

    expect(result).toHaveLength(2);
    expect(result[0]).toMatchObject({ description: 'Mercadona', amount: 45.3, type: 'expense' });
    expect(result[1]).toMatchObject({ description: 'Nómina', amount: 1500, type: 'income' });
  });

  it('devuelve un array vacío si no hay filas con fecha', () => {
    const buffer = buildXlsx([['Fecha', 'Concepto', 'Importe']]);

    expect(extractValidTransactionsFromExcel(buffer)).toEqual([]);
  });
});
