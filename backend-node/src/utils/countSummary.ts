/** Un recuento con su nombre en singular y plural: `{ count: 2, singular: 'gasto', plural: 'gastos' }`. */
export interface NamedCount {
  count: number;
  singular: string;
  plural: string;
}

/**
 * Describe en español los recuentos distintos de cero: "3 gastos, 1 ingreso y 2 presupuestos".
 * Devuelve una cadena vacía si todos son cero.
 */
export const describeCounts = (counts: NamedCount[]): string => {
  const parts = counts
    .filter(({ count }) => count > 0)
    .map(({ count, singular, plural }) => `${count} ${count === 1 ? singular : plural}`);
  if (parts.length <= 1) return parts.join('');
  return `${parts.slice(0, -1).join(', ')} y ${parts[parts.length - 1]}`;
};
