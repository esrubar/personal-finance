import { render, screen } from '@testing-library/react';
import { AuthProvider } from './AuthContext';
import { useAuth } from '../hooks/useAuth';
import axios from '../api/axios';

vi.mock('../api/axios', () => ({ default: { get: vi.fn() } }));

const Session = () => {
  const { user, isAuthenticated } = useAuth();
  if (isAuthenticated === null) return <p>cargando</p>;
  return <p>{isAuthenticated ? `${user?.name} (${user?.role})` : 'sin sesión'}</p>;
};

const renderSession = () =>
  render(
    <AuthProvider>
      <Session />
    </AuthProvider>
  );

describe('AuthProvider al cargar la app', () => {
  it('recupera el usuario de la sesión abierta', async () => {
    // Respuesta real de GET /api/auth/me
    vi.mocked(axios.get).mockResolvedValue({
      data: { authenticated: true, user: { _id: 'u1', name: 'alice', role: 'admin' } },
    });

    renderSession();

    expect(await screen.findByText('alice (admin)')).toBeInTheDocument();
  });

  it('queda sin sesión si la API responde con error', async () => {
    vi.mocked(axios.get).mockRejectedValue(new Error('401'));

    renderSession();

    expect(await screen.findByText('sin sesión')).toBeInTheDocument();
  });
});
