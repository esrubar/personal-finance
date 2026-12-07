// src/api/axios.ts
import axios, { type AxiosResponse } from 'axios';
import qs from 'qs';

const instance = axios.create({
  baseURL: import.meta.env.VITE_API_URL || 'http://localhost:3000', // Usa variables de entorno
  withCredentials: true, // Si necesitas cookies
  paramsSerializer: (params) => {
    return qs.stringify(params, { arrayFormat: 'repeat' });
  },
});

/**
 * Mensaje de error que envía el backend: `{ message }` o, en `/login` y `/register`, texto plano.
 * El texto solo vale en errores 4xx y si no es HTML: lo demás son páginas de error del servidor.
 */
const getBackendMessage = ({ data, status }: AxiosResponse<unknown>): string | undefined => {
  if (typeof data === 'string') {
    const text = data.trim();
    return status < 500 && !text.startsWith('<') ? text : undefined;
  }
  const message = (data as { message?: unknown } | null | undefined)?.message;
  return typeof message === 'string' ? message : undefined;
};

// Un 401 de estas rutas no es una sesión caducada: es una contraseña mala o que no hay sesión.
const AUTH_PATHS = ['/login', '/api/auth/me'];

const isSessionExpired = ({ status, config }: AxiosResponse<unknown>): boolean => {
  const path = (config?.url ?? '').split('?')[0];
  return status === 401 && !AUTH_PATHS.includes(path);
};

let sessionExpiredHandler: (() => void) | undefined;

/**
 * Registra la función a la que se avisa cuando una petición responde 401 porque la sesión ha
 * caducado. Solo hay una registrada a la vez; devuelve la función que la quita.
 */
export const onSessionExpired = (handler: () => void): (() => void) => {
  sessionExpiredHandler = handler;
  return () => {
    if (sessionExpiredHandler === handler) sessionExpiredHandler = undefined;
  };
};

// Sustituye el mensaje de axios ("Request failed with status code 403") por el del backend. El
// error sigue siendo el mismo; los de red y las cancelaciones no tienen `response` y no cambian.
// Además avisa si la sesión ha caducado (ver `onSessionExpired`).
instance.interceptors.response.use(undefined, (error: unknown) => {
  if (axios.isAxiosError(error) && error.response) {
    error.message = getBackendMessage(error.response) || error.message;
    if (isSessionExpired(error.response)) sessionExpiredHandler?.();
  }
  return Promise.reject(error);
});

export default instance;
