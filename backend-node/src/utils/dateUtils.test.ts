import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SERVER_TIME_ZONES, useServerTimeZone } from '../../test/timezone';
import {
  currentMonth,
  getFullYear,
  getMonthRange,
  parseCalendarDay,
  previousMonth,
  toCalendarDay,
} from './dateUtils';

const utc = (iso: string) => new Date(iso);

describe.each(SERVER_TIME_ZONES)('con el servidor en %s', (zone) => {
  useServerTimeZone(zone);

  describe('getMonthRange', () => {
    beforeEach(() => {
      // "Hoy" es el 15 de junio de 2025 para que los valores por defecto sean deterministas
      vi.useFakeTimers({ toFake: ['Date'] });
      vi.setSystemTime(utc('2025-06-15T10:00:00Z'));
    });

    afterEach(() => {
      vi.useRealTimers();
    });

    it('devuelve el primer y último instante del mes pedido en UTC', () => {
      const { firstDay, lastDay } = getMonthRange(2024, 3);

      expect(firstDay).toEqual(utc('2024-03-01T00:00:00.000Z'));
      expect(lastDay).toEqual(utc('2024-03-31T23:59:59.999Z'));
    });

    it('no depende del cambio de hora (marzo y octubre)', () => {
      expect(getMonthRange(2026, 3).lastDay).toEqual(utc('2026-03-31T23:59:59.999Z'));
      expect(getMonthRange(2026, 10).firstDay).toEqual(utc('2026-10-01T00:00:00.000Z'));
      expect(getMonthRange(2026, 10).lastDay).toEqual(utc('2026-10-31T23:59:59.999Z'));
    });

    it('tiene en cuenta los años bisiestos', () => {
      expect(getMonthRange(2024, 2).lastDay).toEqual(utc('2024-02-29T23:59:59.999Z'));
      expect(getMonthRange(2025, 2).lastDay).toEqual(utc('2025-02-28T23:59:59.999Z'));
    });

    it('diciembre termina el último instante del año', () => {
      expect(getMonthRange(2025, 12).lastDay).toEqual(utc('2025-12-31T23:59:59.999Z'));
    });

    it('usa el año actual si no se indica', () => {
      expect(getMonthRange(0, 3).firstDay).toEqual(utc('2025-03-01T00:00:00.000Z'));
    });

    it('usa el mes actual si no se indica', () => {
      expect(getMonthRange(2024, 0).firstDay).toEqual(utc('2024-06-01T00:00:00.000Z'));
      expect(getMonthRange(2024, NaN).firstDay).toEqual(utc('2024-06-01T00:00:00.000Z'));
    });

    it('el mes actual es el de Madrid aunque en UTC aún sea el anterior', () => {
      // 31 de mayo a las 22:30 UTC = 1 de junio a las 00:30 en Madrid
      vi.setSystemTime(utc('2025-05-31T22:30:00Z'));

      expect(getMonthRange(0, 0).firstDay).toEqual(utc('2025-06-01T00:00:00.000Z'));
    });
  });

  describe('getFullYear', () => {
    it('devuelve el rango completo del año en UTC', () => {
      const { firstDay, lastDay } = getFullYear(2024);

      expect(firstDay).toEqual(utc('2024-01-01T00:00:00.000Z'));
      expect(lastDay).toEqual(utc('2024-12-31T23:59:59.999Z'));
    });

    it('sin año usa el de hoy en Madrid', () => {
      vi.useFakeTimers({ toFake: ['Date'] });
      // 31 de diciembre a las 23:30 UTC = 1 de enero en Madrid
      vi.setSystemTime(utc('2025-12-31T23:30:00Z'));

      expect(getFullYear(0).firstDay).toEqual(utc('2026-01-01T00:00:00.000Z'));
      vi.useRealTimers();
    });
  });

  describe('toCalendarDay', () => {
    it.each([
      // Medianoche en Madrid (verano y luego invierno): como guardaba antes el frontend
      ['2026-04-30T22:00:00.000Z', '2026-05-01T00:00:00.000Z'],
      ['2026-01-31T23:00:00.000Z', '2026-02-01T00:00:00.000Z'],
      // Ya es un día de calendario: no cambia
      ['2026-05-01T00:00:00.000Z', '2026-05-01T00:00:00.000Z'],
      // Última hora del día en Madrid
      ['2026-05-01T21:59:59.999Z', '2026-05-01T00:00:00.000Z'],
      ['2026-05-01T22:00:00.000Z', '2026-05-02T00:00:00.000Z'],
    ])('%s cae el día %s en Madrid', (instant, expected) => {
      expect(toCalendarDay(utc(instant))).toEqual(utc(expected));
    });
  });

  describe('currentMonth', () => {
    it('usa el mes de Madrid', () => {
      expect(currentMonth(utc('2026-04-30T22:30:00Z'))).toEqual({ month: 5, year: 2026 });
      expect(currentMonth(utc('2026-04-30T21:30:00Z'))).toEqual({ month: 4, year: 2026 });
    });
  });
});

describe('parseCalendarDay', () => {
  it('devuelve las 00:00 UTC del día', () => {
    expect(parseCalendarDay('2026-05-01')).toEqual(utc('2026-05-01T00:00:00.000Z'));
  });

  it.each(['2026-02-30', '2026-13-01', '2026-5-1', '01/05/2026', '2026-05-01T10:00'])(
    'rechaza %s',
    (value) => {
      expect(parseCalendarDay(value)).toBeNull();
    },
  );
});

describe('previousMonth', () => {
  it.each([
    [5, 2026, { month: 4, year: 2026 }],
    [12, 2026, { month: 11, year: 2026 }],
    [1, 2026, { month: 12, year: 2025 }],
  ])('el anterior a %s/%s es %o', (month, year, expected) => {
    expect(previousMonth(month, year)).toEqual(expected);
  });
});
