import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { message } from 'antd';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { LoginPage } from './LoginPage';
import { useLogin } from '../hooks/useLogin.ts';

vi.mock('../hooks/useLogin.ts');

const login = vi.fn();

const renderLogin = () =>
  render(
    <MemoryRouter initialEntries={['/login']}>
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/overview" element={<div>Overview page</div>} />
      </Routes>
    </MemoryRouter>
  );

describe('LoginPage', () => {
  beforeEach(() => {
    login.mockReset();
    vi.mocked(useLogin).mockReturnValue({ login, loading: false, error: null });
  });

  it('valida que los campos sean obligatorios', async () => {
    renderLogin();

    await userEvent.click(screen.getByRole('button', { name: /iniciar sesión/i }));

    expect(await screen.findByText('Introduce tu nombre de usuario')).toBeInTheDocument();
    expect(screen.getByText('Introduce tu contraseña')).toBeInTheDocument();
    expect(login).not.toHaveBeenCalled();
  });

  it('inicia sesión y navega al overview', async () => {
    login.mockResolvedValue({ _id: '1', name: 'alice', role: 'user' });
    renderLogin();

    await userEvent.type(screen.getByPlaceholderText('Usuario'), 'alice');
    await userEvent.type(screen.getByPlaceholderText('Contraseña'), 'secreta');
    await userEvent.click(screen.getByRole('button', { name: /iniciar sesión/i }));

    expect(await screen.findByText('Overview page')).toBeInTheDocument();
    expect(login).toHaveBeenCalledWith({ name: 'alice', password: 'secreta' });
  });

  it('muestra el error si el login falla y no navega', async () => {
    login.mockRejectedValue(new Error('Usuario o contraseña incorrectos'));
    // message.error de antd se pinta fuera del árbol de React; comprobamos la llamada
    const errorToast = vi.spyOn(message, 'error').mockImplementation(() => (() => {}) as never);
    renderLogin();

    await userEvent.type(screen.getByPlaceholderText('Usuario'), 'alice');
    await userEvent.type(screen.getByPlaceholderText('Contraseña'), 'mala');
    await userEvent.click(screen.getByRole('button', { name: /iniciar sesión/i }));

    await waitFor(() =>
      expect(errorToast).toHaveBeenCalledWith('Usuario o contraseña incorrectos')
    );
    expect(screen.queryByText('Overview page')).not.toBeInTheDocument();
  });
});
