import dayjs from 'dayjs';
import { bankDateToApiDay, formatApiDay, fromApiDay, toApiDay } from './calendarDay';

// Zonas del navegador: Madrid, UTC y una al oeste de UTC, donde las 00:00 UTC son el día anterior
describe.each(['Europe/Madrid', 'UTC', 'America/New_York'])('con el navegador en %s', (zone) => {
  beforeEach(() => {
    vi.stubEnv('TZ', zone);
  });
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('toApiDay envía el día elegido, sin hora', () => {
    expect(toApiDay(dayjs('2026-05-01T23:45:00'))).toBe('2026-05-01');
  });

  it('bankDateToApiDay convierte DD/MM/AAAA', () => {
    expect(bankDateToApiDay('01/05/2026')).toBe('2026-05-01');
  });

  it('fromApiDay da el mismo día a medianoche local', () => {
    const day = fromApiDay('2026-05-01T00:00:00.000Z');

    expect(day.format('YYYY-MM-DD HH:mm')).toBe('2026-05-01 00:00');
    expect(toApiDay(day)).toBe('2026-05-01');
  });

  it('formatApiDay muestra el día guardado', () => {
    expect(formatApiDay('2026-05-01T00:00:00.000Z')).toBe('01/05/2026');
  });
});
