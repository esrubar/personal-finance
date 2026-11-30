const amountFormatter = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 });

// Redondea a 2 decimales como máximo; EPSILON evita errores de coma flotante (1.005 -> 1.01)
export const roundTo2 = (value?: number | null): number => {
  const num = value ?? 0;
  return Math.sign(num) * (Math.round((Math.abs(num) + Number.EPSILON) * 100) / 100);
};

// Importe listo para mostrar: hasta 2 decimales, sin ceros de relleno y con coma de miles
export const formatAmount = (value?: number | null): string =>
  amountFormatter.format(roundTo2(value));
