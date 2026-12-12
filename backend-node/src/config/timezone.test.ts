import { afterEach, describe, expect, it } from 'vitest';
import { appTimeZone, DEFAULT_APP_TIMEZONE, parseAppTimeZone } from './timezone';

describe('parseAppTimeZone', () => {
  it.each([undefined, '', '   '])('sin valor (%j) usa Europe/Madrid', (value) => {
    expect(parseAppTimeZone(value)).toBe(DEFAULT_APP_TIMEZONE);
    expect(DEFAULT_APP_TIMEZONE).toBe('Europe/Madrid');
  });

  it('acepta una zona IANA', () => {
    expect(parseAppTimeZone(' America/New_York ')).toBe('America/New_York');
  });

  it('rechaza una zona que no existe', () => {
    expect(() => parseAppTimeZone('Marte/Olimpo')).toThrow(/APP_TIMEZONE/);
  });
});

describe('appTimeZone', () => {
  const original = process.env.APP_TIMEZONE;
  afterEach(() => {
    if (original === undefined) delete process.env.APP_TIMEZONE;
    else process.env.APP_TIMEZONE = original;
  });

  it('lee APP_TIMEZONE al usarse (el .env se carga después de los imports)', () => {
    delete process.env.APP_TIMEZONE;
    expect(appTimeZone()).toBe('Europe/Madrid');

    process.env.APP_TIMEZONE = 'UTC';
    expect(appTimeZone()).toBe('UTC');
  });
});
