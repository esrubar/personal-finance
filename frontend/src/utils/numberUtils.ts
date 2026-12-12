// `useGrouping`: sin él, es-ES no pone el punto de los miles en los números de 4 cifras (1093,50 €)
const euroFormat = { style: 'currency', currency: 'EUR', useGrouping: true } as const;
const amountFormatter = new Intl.NumberFormat('es-ES', euroFormat);
const axisFormatter = new Intl.NumberFormat('es-ES', { ...euroFormat, minimumFractionDigits: 0 });

// Redondea a 2 decimales como máximo; EPSILON evita errores de coma flotante (1.005 -> 1.01)
export const roundTo2 = (value?: number | null): number => {
  const num = value ?? 0;
  return Math.sign(num) * (Math.round((Math.abs(num) + Number.EPSILON) * 100) / 100);
};

// Importe en euros listo para mostrar, con el símbolo y siempre dos decimales: "1.093,50 €". El
// `+ 0` evita el "-0,00 €" de los negativos que se redondean a 0
export const formatAmount = (value?: number | null): string =>
  amountFormatter.format(roundTo2(value) + 0);

// Importe para el eje de un gráfico: como `formatAmount`, pero sin decimales de relleno ("1.500 €")
export const formatAxisAmount = (value: number): string => axisFormatter.format(value);

// Importe escrito o pegado en un campo, como texto con punto decimal ("1.093,50 €" -> "1093.50").
// Si hay coma, los puntos son de miles; sin coma, solo si separan grupos de 3 cifras ("1.093"). Así
// el punto del teclado numérico también sirve de decimal ("12.5")
export const parseAmountText = (text: string): string => {
  const cleaned = text.replace(/[^\d.,-]/g, '');
  const dotsAreThousands = cleaned.includes(',') || /^-?[1-9]\d{0,2}(\.\d{3})+$/.test(cleaned);
  return (dotsAreThousands ? cleaned.replace(/\./g, '') : cleaned).replace(',', '.');
};

// Porcentaje gastado de un presupuesto, redondeado al entero. Devuelve null si no hay presupuesto
// (0, negativo o ausente): no tiene sentido un porcentaje contra un presupuesto de 0
export const budgetUsagePercent = (spent?: number | null, budget?: number | null): number | null =>
  budget != null && budget > 0 ? Math.round(((spent ?? 0) / budget) * 100) : null;
