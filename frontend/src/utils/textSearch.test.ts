import { matchesText } from './textSearch';

describe('matchesText', () => {
  it.each([
    ['Nómina', 'nomina'],
    ['Nomina', 'NÓMINA'],
    ['Cumpleaños', 'cumpleanos'],
    ['Comida fuera', 'fuera'],
    ['Comida', '  comida '],
  ])('"%s" coincide con "%s"', (text, query) => {
    expect(matchesText(text, query)).toBe(true);
  });

  it('no coincide si el texto no contiene la búsqueda', () => {
    expect(matchesText('Comida', 'ocio')).toBe(false);
  });

  it('una búsqueda vacía coincide con todo, también sin texto', () => {
    expect(matchesText('Comida', '  ')).toBe(true);
    expect(matchesText(undefined, '')).toBe(true);
  });

  it('sin texto no coincide con ninguna búsqueda', () => {
    expect(matchesText(undefined, 'comida')).toBe(false);
  });
});
