/** Primer y último instante de un mes (1-12). Sin año o sin mes usa los actuales. */
export const getMonthRange = (selectedYear: number, selectedMonth: number) => {
  const now = new Date();

  const year = selectedYear || now.getFullYear();
  const month = selectedMonth ? selectedMonth - 1 : now.getMonth();
  const firstDay = new Date(year, month, 1);
  const lastDay = new Date(year, month + 1, 0, 23, 59, 59, 999);
  return { firstDay, lastDay };
};

/**
 * Zona horaria del servidor (p. ej. `Europe/Madrid` en local, `UTC` en Vercel). Es la que usan
 * `getMonthRange` y `getFullYear` al crear las fechas, así que cualquier agrupación por mes en
 * MongoDB (que por defecto usa UTC) tiene que usarla también para coincidir con ellas.
 */
export const serverTimeZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone;

/** Mes (1-12) y año del mes anterior: el de enero es diciembre del año anterior. */
export const previousMonth = (month: number, year: number) =>
  month === 1 ? { month: 12, year: year - 1 } : { month: month - 1, year };

export const getFullYear = (selectedYear: number) => {
  const now = new Date();

  const year = selectedYear || now.getFullYear();

  const firstDay = new Date(year, 0, 1);
  const lastDay = new Date(year, 11, 31, 23, 59, 59, 999);
  return { firstDay, lastDay };
};

export const monthNames = [
  '',
  'Ene',
  'Feb',
  'Mar',
  'Abr',
  'May',
  'Jun',
  'Jul',
  'Ago',
  'Sep',
  'Oct',
  'Nov',
  'Dic',
];
