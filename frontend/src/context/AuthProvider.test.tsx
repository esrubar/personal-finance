import type { MockInstance } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { message } from 'antd';
import { AxiosError, type InternalAxiosRequestConfig } from 'axios';
import { AuthProvider } from './AuthProvider';
import { useAuth } from '../hooks/useAuth';
import { PrivateRoute } from '../components/PrivateRoute';
import { PublicRoute } from '../components/PublicRoute';
import api from '../api/axios';
import * as loginDataSource from '../data/loginDataSource';
import { preloadPage } from '../pages/privatePages';

vi.mock('../pages/privatePages', () => ({ preloadPage: vi.fn() }));

const alice = { _id: 'u1', name: 'alice', role: 'admin' };

/**
 * Adaptador de axios que simula la API sin hacer peticiones reales: así se ejecutan los
 * interceptores de verdad. `/api/auth/me` responde con `me` o 401 si no hay sesión; `/login`, con
 * 401 de contraseña mala; el resto, con 401 de token caducado.
 */
const fakeApi = (me: typeof alice | null) => async (config: InternalAxiosRequestConfig) => {
  const reply = (status: number, data: unknown) => ({
    data,
    status,
    statusText: '',
    headers: {},
    config,
  });
  if (config.url === '/api/auth/me' && me) return reply(200, { authenticated: true, user: me });

  const message = config.url === '/login' ? 'Usuario o contraseña incorrectos' : 'Token inválido';
  throw new AxiosError(
    'Request failed with status code 401',
    'ERR_BAD_REQUEST',
    config,
    {},
    {
      ...reply(401, { message }),
    }
  );
};

const Session = () => {
  const { user, isAuthenticated } = useAuth();
  if (isAuthenticated === null) return <p>cargando</p>;
  return <p>{isAuthenticated ? `${user?.name} (${user?.role})` : 'sin sesión'}</p>;
};

/** La app con las rutas reales: `/` es el login (público) y `/overview` necesita sesión. */
const renderApp = (path: string) =>
  render(
    <AuthProvider>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route element={<PublicRoute />}>
            <Route path="/" element={<p>página de login</p>} />
          </Route>
          <Route element={<PrivateRoute />}>
            <Route path="/overview" element={<Session />} />
          </Route>
        </Routes>
      </MemoryRouter>
    </AuthProvider>
  );

const failedRequest = (url: string) => act(() => api.get(url).then(undefined, () => {}));

let infoSpy: MockInstance<typeof message.info>;

beforeEach(() => {
  vi.mocked(preloadPage).mockReset().mockResolvedValue();
  infoSpy = vi.spyOn(message, 'info').mockImplementation(() => undefined as never);
});

afterEach(() => {
  api.defaults.adapter = undefined;
  vi.restoreAllMocks();
});

describe('AuthProvider al cargar la app', () => {
  it('recupera el usuario de la sesión abierta', async () => {
    api.defaults.adapter = fakeApi(alice);

    renderApp('/overview');

    expect(await screen.findByText('alice (admin)')).toBeInTheDocument();
  });

  it('queda sin sesión si la API responde con error', async () => {
    api.defaults.adapter = fakeApi(null);

    renderApp('/overview');

    expect(await screen.findByText('página de login')).toBeInTheDocument();
    expect(infoSpy).not.toHaveBeenCalled();
  });
});

describe('AuthProvider al precargar la página', () => {
  // AuthProvider está fuera del router y lee la URL del navegador
  const openApp = (path: string) => {
    window.history.replaceState(null, '', path);
    renderApp(path);
  };

  /** Deja pendiente la descarga de la página hasta que se llame a la función que devuelve. */
  const holdDownload = () => {
    let finish = () => {};
    vi.mocked(preloadPage).mockReturnValue(new Promise((resolve) => (finish = resolve)));
    return () => act(async () => finish());
  };

  /** Espera a que se procese la respuesta de `/api/auth/me`. */
  const settle = () => act(() => new Promise((resolve) => setTimeout(resolve, 20)));

  afterEach(() => window.history.replaceState(null, '', '/'));

  it('la pide sin esperar a la sesión y abre la sesión cuando está descargada', async () => {
    api.defaults.adapter = fakeApi(alice);
    const finishDownload = holdDownload();

    openApp('/overview');
    expect(preloadPage).toHaveBeenCalledExactlyOnceWith('/overview');

    await settle();
    expect(screen.queryByText('alice (admin)')).not.toBeInTheDocument();

    await finishDownload();
    expect(screen.getByText('alice (admin)')).toBeInTheDocument();
  });

  it('sin sesión muestra el login sin esperar a la descarga', async () => {
    api.defaults.adapter = fakeApi(null);
    holdDownload();

    openApp('/overview');

    expect(await screen.findByText('página de login')).toBeInTheDocument();
  });

  it('abre la sesión aunque falle la descarga', async () => {
    api.defaults.adapter = fakeApi(alice);
    vi.mocked(preloadPage).mockRejectedValue(new Error('sin conexión'));

    openApp('/overview');

    expect(await screen.findByText('alice (admin)')).toBeInTheDocument();
  });

  it('en / descarga el resumen si hay sesión', async () => {
    api.defaults.adapter = fakeApi(alice);

    openApp('/');

    expect(await screen.findByText('alice (admin)')).toBeInTheDocument();
    expect(preloadPage).toHaveBeenCalledWith('/overview');
  });

  it('en / no descarga el resumen si no hay sesión', async () => {
    api.defaults.adapter = fakeApi(null);

    openApp('/');

    expect(await screen.findByText('página de login')).toBeInTheDocument();
    expect(preloadPage).not.toHaveBeenCalledWith('/overview');
  });
});

describe('AuthProvider cuando caduca la sesión', () => {
  beforeEach(async () => {
    api.defaults.adapter = fakeApi(alice);
    renderApp('/overview');
    await screen.findByText('alice (admin)');
  });

  it('un 401 cierra la sesión, avisa y redirige a /', async () => {
    await failedRequest('/api/expenses');

    expect(await screen.findByText('página de login')).toBeInTheDocument();
    expect(infoSpy).toHaveBeenCalledExactlyOnceWith('Tu sesión ha caducado');
  });

  it('avisa una sola vez aunque fallen varias peticiones a la vez', async () => {
    await act(() =>
      Promise.allSettled(
        ['/api/expenses', '/api/incomes', '/api/overview'].map((url) => api.get(url))
      )
    );

    expect(await screen.findByText('página de login')).toBeInTheDocument();
    expect(infoSpy).toHaveBeenCalledOnce();
  });

  it.each(['/login', '/api/auth/me'])('un 401 de %s no cierra la sesión', async (url) => {
    await failedRequest(url);

    expect(screen.getByText('alice (admin)')).toBeInTheDocument();
    expect(infoSpy).not.toHaveBeenCalled();
  });
});

describe('AuthProvider en el login', () => {
  it('una contraseña mala no muestra el aviso de sesión caducada', async () => {
    api.defaults.adapter = fakeApi(null);
    renderApp('/');
    await screen.findByText('página de login');

    await act(() =>
      expect(loginDataSource.login({ name: 'alice', password: 'mala' })).rejects.toThrow(
        'Usuario o contraseña incorrectos'
      )
    );

    expect(screen.getByText('página de login')).toBeInTheDocument();
    expect(infoSpy).not.toHaveBeenCalled();
  });
});
