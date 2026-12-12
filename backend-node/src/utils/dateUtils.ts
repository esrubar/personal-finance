import dayjs from 'dayjs';
import timezone from 'dayjs/plugin/timezone';
import utc from 'dayjs/plugin/utc';
import { appTimeZone } from '../config/timezone';

dayjs.extend(utc);
dayjs.extend(timezone);

/*
 * Las fechas de los movimientos (`transactionDate` de gastos e ingresos y `date` de las
 * aportaciones) son días de calendario sin hora: se guardan como las 00:00 UTC de ese día. Por
 * eso los rangos de mes y año se calculan en UTC y el resultado no depende de la zona horaria del
 * servidor (Vercel corre en UTC, en local suele ser Europe/Madrid).
 */

const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;

/** 00:00 UTC del día indicado (mes 1-12). */
const utcDay = (year: number, month: number, day: number) =>
  new Date(Date.UTC(year, month - 1, day));

/**
 * Día de calendario de un texto `AAAA-MM-DD`, como 00:00 UTC. Devuelve `null` si no tiene ese
 * formato o es una fecha imposible (p. ej. `2026-02-30`).
 */
export const parseCalendarDay = (value: string): Date | null => {
  if (!ISO_DAY.test(value)) return null;
  const [year, month, day] = value.split('-').map(Number);
  const date = utcDay(year, month, day);
  return date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
    ? date
    : null;
};

/** Día de calendario (00:00 UTC) en el que cae un instante en la zona horaria de la app. */
export const toCalendarDay = (instant: Date): Date => {
  const day = dayjs(instant).tz(appTimeZone()).format('YYYY-MM-DD');
  return parseCalendarDay(day) as Date;
};

/** El día de hoy en la zona horaria de la app, como 00:00 UTC. */
export const today = (now: Date = new Date()) => toCalendarDay(now);

/** Mes (1-12) y año de hoy en la zona horaria de la app. */
export const currentMonth = (now: Date = new Date()) => {
  const day = today(now);
  return { month: day.getUTCMonth() + 1, year: day.getUTCFullYear() };
};

/** Formatea un día de calendario (00:00 UTC) como `AAAA-MM-DD`. */
export const formatCalendarDay = (day: Date) => day.toISOString().slice(0, 10);

/** Suma días a un día de calendario. */
export const addDays = (day: Date, days: number) =>
  utcDay(day.getUTCFullYear(), day.getUTCMonth() + 1, day.getUTCDate() + days);

/**
 * Primer y último instante de un mes (1-12) en UTC. Sin año o sin mes usa los de hoy en la zona
 * horaria de la app.
 */
export const getMonthRange = (selectedYear: number, selectedMonth: number) => {
  const now = currentMonth();

  const year = selectedYear || now.year;
  const month = selectedMonth || now.month;
  const firstDay = utcDay(year, month, 1);
  const lastDay = new Date(utcDay(year, month + 1, 1).getTime() - 1);
  return { firstDay, lastDay };
};

/** Mes (1-12) y año del mes anterior: el de enero es diciembre del año anterior. */
export const previousMonth = (month: number, year: number) =>
  month === 1 ? { month: 12, year: year - 1 } : { month: month - 1, year };

/** Primer y último instante de un año en UTC. Sin año usa el de hoy en la zona de la app. */
export const getFullYear = (selectedYear: number) => {
  const year = selectedYear || currentMonth().year;

  const firstDay = utcDay(year, 1, 1);
  const lastDay = new Date(utcDay(year + 1, 1, 1).getTime() - 1);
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
