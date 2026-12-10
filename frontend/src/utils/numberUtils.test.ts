import { budgetUsagePercent, formatAmount, roundTo2 } from './numberUtils';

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

describe('formatAmount', () => {
  it.each([
    [100, '100'],
    [12.5, '12.5'],
    [12.345, '12.35'],
    [123.4500000001, '123.45'],
    [1234567.891, '1,234,567.89'],
    [-50.255, '-50.26'],
    [undefined, '0'],
  ])('formatea %s como %s', (value, expected) => {
    expect(formatAmount(value)).toBe(expected);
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
