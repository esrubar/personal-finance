// Si el cambio frente al mes anterior es bueno, malo o ninguno
export type ChangeTone = 'good' | 'bad' | 'neutral';

export interface MonthChange {
  // Variación en % (redondeada al entero) frente al mes anterior
  percent: number;
  direction: 'up' | 'down' | 'same';
  tone: ChangeTone;
}

/**
 * Variación de una cifra frente al mes anterior. `higherIsBetter` dice si subir es bueno
 * (ingresos, ahorro) o malo (gasto). Devuelve null si el mes anterior es 0 o negativo: no hay
 * base con la que calcular un porcentaje.
 */
export const monthChange = (
  current: number,
  previous: number,
  higherIsBetter: boolean
): MonthChange | null => {
  if (previous <= 0) return null;
  const percent = Math.round(((current - previous) / previous) * 100);
  if (percent === 0) return { percent, direction: 'same', tone: 'neutral' };
  const direction = percent > 0 ? 'up' : 'down';
  const isGood = (direction === 'up') === higherIsBetter;
  return { percent, direction, tone: isGood ? 'good' : 'bad' };
};
