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

/** Mensaje de error que envía el backend en `{ message }`; cualquier otro cuerpo se ignora. */
const getBackendMessage = ({ data }: AxiosResponse<unknown>): string | undefined => {
  const message = (data as { message?: unknown } | null | undefined)?.message;
  return typeof message === 'string' ? message : undefined;
};

// Sustituye el mensaje de axios ("Request failed with status code 403") por el del backend. El
// error sigue siendo el mismo; los de red y las cancelaciones no tienen `response` y no cambian.
instance.interceptors.response.use(undefined, (error: unknown) => {
  if (axios.isAxiosError(error) && error.response) {
    error.message = getBackendMessage(error.response) || error.message;
  }
  return Promise.reject(error);
});

export default instance;
