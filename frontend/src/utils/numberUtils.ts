const amountFormatter = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 });

// Redondea a 2 decimales como máximo; EPSILON evita errores de coma flotante (1.005 -> 1.01)
export const roundTo2 = (value?: number | null): number => {
  const num = value ?? 0;
  return Math.sign(num) * (Math.round((Math.abs(num) + Number.EPSILON) * 100) / 100);
};

// Importe listo para mostrar: hasta 2 decimales, sin ceros de relleno y con coma de miles
export const formatAmount = (value?: number | null): string =>
  amountFormatter.format(roundTo2(value));

// Porcentaje gastado de un presupuesto, redondeado al entero. Devuelve null si no hay presupuesto
// (0, negativo o ausente): no tiene sentido un porcentaje contra un presupuesto de 0
export const budgetUsagePercent = (spent?: number | null, budget?: number | null): number | null =>
  budget != null && budget > 0 ? Math.round(((spent ?? 0) / budget) * 100) : null;
