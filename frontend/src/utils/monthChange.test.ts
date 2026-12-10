import { monthChange } from './monthChange';

describe('monthChange', () => {
  it('calcula la variación en % redondeada al entero', () => {
    expect(monthChange(112, 100, true)).toEqual({ percent: 12, direction: 'up', tone: 'good' });
    expect(monthChange(2, 3, true)).toEqual({ percent: -33, direction: 'down', tone: 'bad' });
  });

  it('subir es malo y bajar es bueno si la cifra es un gasto', () => {
    expect(monthChange(150, 100, false)).toMatchObject({ direction: 'up', tone: 'bad' });
    expect(monthChange(50, 100, false)).toMatchObject({ direction: 'down', tone: 'good' });
  });

  it('una variación que redondea a 0 % es neutra', () => {
    expect(monthChange(100.4, 100, true)).toEqual({
      percent: 0,
      direction: 'same',
      tone: 'neutral',
    });
  });

  it.each([0, -20])('devuelve null si el mes anterior es %s', (previous) => {
    expect(monthChange(100, previous, true)).toBeNull();
  });
});
