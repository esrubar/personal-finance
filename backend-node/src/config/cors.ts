import { CorsOptions } from 'cors';

/** Orígenes permitidos si no se define `CORS_ORIGINS`: solo el desarrollo en local. */
export const DEFAULT_CORS_ORIGINS = ['http://localhost:5173', 'http://localhost:3000'];

/**
 * Orígenes de `CORS_ORIGINS`, separados por comas (`https://a.app,https://b.app`). Sin la variable
 * (o vacía) se usan los de local, así que en producción hay que definirla.
 */
export const parseCorsOrigins = (value: string | undefined): string[] => {
  const origins = (value ?? '')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);
  return origins.length > 0 ? origins : DEFAULT_CORS_ORIGINS;
};

export const buildCorsOptions = (origins: string[]): CorsOptions => ({
  origin: origins,
  methods: 'GET,POST,PUT,DELETE,OPTIONS',
  allowedHeaders: 'Content-Type,Authorization',
  credentials: true,
});
