import { getMonthNameCapitalized } from './dateUtils';

describe('getMonthNameCapitalized', () => {
  it.each([
    [1, 'Enero'],
    [5, 'Mayo'],
    [12, 'Diciembre'],
  ])('mes %i → %s', (month, expected) => {
    expect(getMonthNameCapitalized(month)).toBe(expected);
  });

  it('admite otro locale', () => {
    expect(getMonthNameCapitalized(3, 'en-US')).toBe('March');
  });

  it.each([0, 13, -1])('devuelve "Invalid month" para %i', (month) => {
    expect(getMonthNameCapitalized(month)).toBe('Invalid month');
  });
});
