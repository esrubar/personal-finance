import {
  budgetUsagePercent,
  formatAmount,
  formatAxisAmount,
  parseAmountText,
  roundTo2,
} from './numberUtils';

describe('roundTo2', () => {
  it.each([
    [100, 100],
    [12.5, 12.5],
    [12.345, 12.35],
    [1.005, 1.01],
    [0.1 + 0.2, 0.3],
    [-12.345, -12.35],
    [undefined, 0],
    [null, 0],
  ])('redondea %s a %s', (value, expected) => {
    expect(roundTo2(value)).toBe(expected);
  });
});

// Intl separa el importe del símbolo con un espacio duro, para que no se partan en dos líneas
const euros = (text: string) => text.replace(' €', '\u00a0€');

describe('formatAmount', () => {
  it.each([
    [100, '100,00 €'],
    [12.5, '12,50 €'],
    [12.345, '12,35 €'],
    [123.4500000001, '123,45 €'],
    [1093.5, '1.093,50 €'],
    [1234567.891, '1.234.567,89 €'],
    [-50.255, '-50,26 €'],
    [-0.001, '0,00 €'],
    [undefined, '0,00 €'],
    [null, '0,00 €'],
  ])('formatea %s como %s', (value, expected) => {
    expect(formatAmount(value)).toBe(euros(expected));
  });
});

describe('formatAxisAmount', () => {
  it.each([
    [0, '0 €'],
    [1500, '1.500 €'],
    [0.5, '0,5 €'],
  ])('formatea %s como %s, sin decimales de relleno', (value, expected) => {
    expect(formatAxisAmount(value)).toBe(euros(expected));
  });
});

describe('parseAmountText', () => {
  it.each([
    ['12,50', '12.50'],
    ['12,', '12.'],
    ['12.5', '12.5'],
    ['0.125', '0.125'],
    ['1.093', '1093'],
    ['1.093,50 €', '1093.50'],
    ['-45,30', '-45.30'],
    ['', ''],
  ])('lee "%s" como "%s"', (text, expected) => {
    expect(parseAmountText(text)).toBe(expected);
  });
});

describe('budgetUsagePercent', () => {
  it.each([
    [31, 100, 31],
    [150, 100, 150],
    [0, 100, 0],
    [1, 3, 33],
    [2, 3, 67],
    [undefined, 100, 0],
  ])('%s de %s es un %s %%', (spent, budget, expected) => {
    expect(budgetUsagePercent(spent, budget)).toBe(expected);
  });

  it.each([0, -50, null, undefined])('devuelve null si el presupuesto es %s', (budget) => {
    expect(budgetUsagePercent(120, budget)).toBeNull();
  });
});
