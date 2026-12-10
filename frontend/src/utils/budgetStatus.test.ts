import { budgetStatus } from './budgetStatus';

describe('budgetStatus', () => {
  it.each([
    [0, 100, 'within'],
    [79.99, 100, 'within'],
    [80, 100, 'warning'],
    [100, 100, 'warning'],
    [100.01, 100, 'over'],
    [120, 0, 'noBudget'],
    [120, -50, 'noBudget'],
    [120, null, 'noBudget'],
    [120, undefined, 'noBudget'],
  ])('%s gastado de %s es %s', (spent, budget, expected) => {
    expect(budgetStatus(spent, budget)).toBe(expected);
  });
});
