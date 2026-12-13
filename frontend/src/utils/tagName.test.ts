import { isSameTagName } from './tagName';

describe('isSameTagName', () => {
  it.each([
    ['Boda Lucía', 'boda lucia', true],
    ['Boda  Lucía ', 'Boda Lucía', true],
    ['Boda', 'Boda Lucía', false],
    ['Año', 'Ano', false],
    ['AÑO', 'año', true],
  ])('"%s" y "%s": %s', (a, b, expected) => {
    expect(isSameTagName(a, b)).toBe(expected);
  });
});
