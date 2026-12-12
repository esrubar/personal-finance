import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { AppRoutes } from './App';
import { useAuth } from './hooks/useAuth';
import { useLogout } from './hooks/useLogin';

vi.mock('./hooks/useAuth');
vi.mock('./hooks/useLogin');

// Las páginas se sustituyen por un texto para probar solo el enrutado
vi.mock('./pages/OverviewPage', () => ({ OverviewPage: () => <div>Overview page</div> }));
vi.mock('./pages/CategoriesPage', () => ({ CategoriesPage: () => <div>Categories page</div> }));
vi.mock('./pages/UsersPage', () => ({ UsersPage: () => <div>Users page</div> }));
vi.mock('./pages/LoginPage.tsx', () => ({ LoginPage: () => <div>Login page</div> }));

type AuthState = ReturnType<typeof useAuth>;

const mockAuth = (user: AuthState['user'], isAuthenticated: boolean) =>
  vi.mocked(useAuth).mockReturnValue({
    user,
    isAuthenticated,
    setUser: vi.fn(),
    setIsAuthenticated: vi.fn(),
  } as AuthState);

const renderAt = (path: string) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <AppRoutes />
    </MemoryRouter>
  );

describe('AppRoutes', () => {
  beforeEach(() => {
    vi.mocked(useLogout).mockReturnValue({ logout: vi.fn() } as unknown as ReturnType<
      typeof useLogout
    >);
  });

  it('redirige a /overview a un usuario normal que abre /users', async () => {
    mockAuth({ _id: '1', name: 'alice', role: 'user' } as AuthState['user'], true);
    renderAt('/users');

    expect(await screen.findByText('Overview page')).toBeInTheDocument();
    expect(screen.queryByText('Users page')).not.toBeInTheDocument();
  });

  it('deja entrar a /users a un admin', async () => {
    mockAuth({ _id: '2', name: 'admin', role: 'admin' } as AuthState['user'], true);
    renderAt('/users');

    expect(await screen.findByText('Users page')).toBeInTheDocument();
  });

  it('mientras se descarga la página muestra la espera sin quitar el menú', async () => {
    mockAuth({ _id: '1', name: 'alice', role: 'user' } as AuthState['user'], true);
    renderAt('/categories');

    expect(screen.getByRole('status', { name: 'Cargando página' })).toBeInTheDocument();
    expect(screen.getByText('Plan mensual')).toBeInTheDocument();

    expect(await screen.findByText('Categories page')).toBeInTheDocument();
    expect(screen.queryByRole('status', { name: 'Cargando página' })).not.toBeInTheDocument();
  });

  it('muestra un 404 en una URL desconocida y su enlace lleva a /overview', async () => {
    mockAuth({ _id: '1', name: 'alice', role: 'user' } as AuthState['user'], true);
    renderAt('/no-existe');

    expect(screen.getByText('La página que buscas no existe.')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Volver al resumen' }));

    expect(await screen.findByText('Overview page')).toBeInTheDocument();
  });

  it('manda al login a quien no ha iniciado sesión y abre una URL desconocida', () => {
    mockAuth(null, false);
    renderAt('/no-existe');

    expect(screen.getByText('Login page')).toBeInTheDocument();
  });
});
