import axios, { AxiosError, CanceledError, type InternalAxiosRequestConfig } from 'axios';
import api, { onSessionExpired } from './axios';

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

describe('aviso de sesión caducada', () => {
  const handler = vi.fn();
  let unsubscribe: () => void;

  beforeEach(() => {
    handler.mockClear();
    unsubscribe = onSessionExpired(handler);
  });

  afterEach(() => unsubscribe());

  const request = (url: string, status: number) =>
    api.get(url, { adapter: failWith(status, '{"message":"Token inválido"}') }).catch(() => {});

  it('avisa ante un 401 de cualquier petición de datos', async () => {
    await request('/api/expenses', 401);
    await request('/api/overview?month=1', 401);

    expect(handler).toHaveBeenCalledTimes(2);
  });

  it('el 401 se sigue rechazando con el mensaje del backend', async () => {
    expect(await getError(401, '{"message":"Token inválido"}')).toMatchObject({
      message: 'Token inválido',
      response: { status: 401 },
    });
  });

  it.each(['/login', '/api/auth/me'])('no avisa ante un 401 de %s', async (url) => {
    await request(url, 401);

    expect(handler).not.toHaveBeenCalled();
  });

  it.each([403, 404, 500])('no avisa ante un %i', async (status) => {
    await request('/api/expenses', status);

    expect(handler).not.toHaveBeenCalled();
  });

  it('no avisa ante un error de red', async () => {
    const networkError = new AxiosError('Network Error', AxiosError.ERR_NETWORK);
    await api.get('/api/expenses', { adapter: () => Promise.reject(networkError) }).catch(() => {});

    expect(handler).not.toHaveBeenCalled();
  });

  it('deja de avisar cuando se quita la función registrada', async () => {
    unsubscribe();
    await request('/api/expenses', 401);

    expect(handler).not.toHaveBeenCalled();
  });

  it('quitar una función ya sustituida no quita la nueva', async () => {
    const other = vi.fn();
    const unsubscribeOther = onSessionExpired(other);
    unsubscribe();
    await request('/api/expenses', 401);

    expect(other).toHaveBeenCalledOnce();
    unsubscribeOther();
  });
});
