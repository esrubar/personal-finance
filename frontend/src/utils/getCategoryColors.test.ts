import { getColorForCategory } from './getCategoryColors';

const PALETTE = [
  'magenta',
  'red',
  'volcano',
  'orange',
  'gold',
  'lime',
  'green',
  'cyan',
  'blue',
  'geekblue',
  'purple',
];

describe('getColorForCategory', () => {
  it('devuelve siempre el mismo color para el mismo nombre', () => {
    expect(getColorForCategory('Comida')).toBe(getColorForCategory('Comida'));
  });

  it.each(['', 'Comida', 'Transporte', 'Ocio y restaurantes', 'ñandú 🎉'])(
    'devuelve un color de la paleta para "%s"',
    (name) => {
      expect(PALETTE).toContain(getColorForCategory(name));
    },
  );
});
