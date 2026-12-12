// src/api/axios.ts
import axios, { AxiosError, type AxiosResponse } from 'axios';
import qs from 'qs';

const instance = axios.create({
  baseURL: import.meta.env.VITE_API_URL || 'http://localhost:3000', // Usa variables de entorno
  withCredentials: true, // Si necesitas cookies
  paramsSerializer: (params) => {
    return qs.stringify(params, { arrayFormat: 'repeat' });
  },
});

/** Mensaje de error que envía el backend en `{ message }`; cualquier otro cuerpo se ignora. */
const getBackendMessage = ({ data }: AxiosResponse<unknown>): string | undefined => {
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

// Sustituye el mensaje de axios, que está en inglés ("Request failed with status code 403",
// "Network Error"), por el del backend o por uno propio. El error sigue siendo el mismo; las
// cancelaciones no cambian.
// Además avisa si la sesión ha caducado (ver `onSessionExpired`).
instance.interceptors.response.use(undefined, (error: unknown) => {
  if (axios.isAxiosError(error) && error.response) {
    error.message =
      getBackendMessage(error.response) ||
      `El servidor ha respondido con un error (${error.response.status})`;
    if (isSessionExpired(error.response)) sessionExpiredHandler?.();
  } else if (axios.isAxiosError(error) && error.code === AxiosError.ERR_NETWORK) {
    error.message = 'No se ha podido conectar con el servidor';
  }
  return Promise.reject(error);
});

export default instance;
