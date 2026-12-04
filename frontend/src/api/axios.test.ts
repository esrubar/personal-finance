import axios, { AxiosError, CanceledError, type InternalAxiosRequestConfig } from 'axios';
import api from './axios';

/** Adaptador que responde con un error HTTP y el cuerpo en bruto, sin hacer peticiones reales. */
const failWith = (status: number, body: string) => async (config: InternalAxiosRequestConfig) => {
  const response = { data: body, status, statusText: '', headers: {}, config };
  throw new AxiosError(
    `Request failed with status code ${status}`,
    AxiosError.ERR_BAD_REQUEST,
    config,
    {},
    response
  );
};

const getError = (status: number, body: string) =>
  api.get('/test', { adapter: failWith(status, body) }).catch((err: unknown) => err);

describe('mensajes de error de la API', () => {
  it.each([
    { body: '{"message":"No tienes permiso para acceder a este gasto"}', status: 403 },
    { body: '{"message":"Error interno del servidor"}', status: 500 },
  ])('usa el { message } de una respuesta $status', async ({ body, status }) => {
    const error = await getError(status, body);

    expect(error).toMatchObject({ message: JSON.parse(body).message, response: { status } });
    expect(axios.isAxiosError(error)).toBe(true);
  });

  it('usa el texto plano que responden /login y /register', async () => {
    expect(await getError(401, 'password is invalid')).toMatchObject({
      message: 'password is invalid',
    });
  });

  it.each([
    { name: 'un cuerpo vacío', status: 401, body: '' },
    { name: 'un JSON sin message', status: 401, body: '{}' },
    { name: 'un JSON null', status: 400, body: 'null' },
    { name: 'un message que no es texto', status: 400, body: '{"message":{"code":1}}' },
    { name: 'una página HTML', status: 404, body: '\n<!DOCTYPE html><p>Cannot GET /test</p>' },
    { name: 'texto plano de un 5xx', status: 504, body: 'FUNCTION_INVOCATION_TIMEOUT' },
  ])('mantiene el mensaje de axios con $name', async ({ status, body }) => {
    expect(await getError(status, body)).toMatchObject({
      message: `Request failed with status code ${status}`,
    });
  });

  it('no cambia los errores de red', async () => {
    const networkError = new AxiosError('Network Error', AxiosError.ERR_NETWORK);

    await expect(api.get('/test', { adapter: () => Promise.reject(networkError) })).rejects.toBe(
      networkError
    );
    expect(networkError.message).toBe('Network Error');
  });

  it('una petición abortada se sigue reconociendo como cancelada', async () => {
    const controller = new AbortController();
    const request = api.get('/test', {
      signal: controller.signal,
      adapter: (config) =>
        new Promise((_resolve, reject) => {
          config.signal?.addEventListener?.('abort', () => reject(new CanceledError()));
        }),
    });
    const error = request.catch((err: unknown) => err);

    controller.abort();

    expect(axios.isCancel(await error)).toBe(true);
  });

  it('no toca las respuestas correctas', async () => {
    const { data } = await api.get('/test', {
      adapter: async (config) => ({
        data: '{"message":"ok"}',
        status: 200,
        statusText: 'OK',
        headers: {},
        config,
      }),
    });

    expect(data).toEqual({ message: 'ok' });
  });
});
