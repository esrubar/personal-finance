import dayjs, { type Dayjs } from 'dayjs';
import customParseFormat from 'dayjs/plugin/customParseFormat';
import utc from 'dayjs/plugin/utc';

dayjs.extend(customParseFormat);
dayjs.extend(utc);

/*
 * Las fechas de los movimientos son días de calendario sin hora. La API los recibe como
 * `AAAA-MM-DD` y los devuelve como las 00:00 UTC de ese día (`2026-05-01T00:00:00.000Z`). Para
 * mostrarlos hay que leerlos en UTC: en la hora local de un navegador al oeste de UTC serían el
 * día anterior.
 */

const API_DAY_FORMAT = 'YYYY-MM-DD';

/** Día elegido (en la hora local del navegador) en el formato que espera la API. */
export const toApiDay = (date: Dayjs): string => date.format(API_DAY_FORMAT);

/** Fecha `DD/MM/AAAA` de un extracto bancario en el formato de la API. */
export const bankDateToApiDay = (value: string): string =>
  dayjs(value, 'DD/MM/YYYY').format(API_DAY_FORMAT);

/**
 * Día de calendario que devuelve la API como `Dayjs` a medianoche local de ese día, para el
 * DatePicker o para formatearlo.
 */
export const fromApiDay = (value: string | Date): Dayjs =>
  dayjs(dayjs.utc(value).format(API_DAY_FORMAT), API_DAY_FORMAT);

/** Día de calendario de la API como `DD/MM/AAAA`. */
export const formatApiDay = (value: string | Date): string => dayjs.utc(value).format('DD/MM/YYYY');
