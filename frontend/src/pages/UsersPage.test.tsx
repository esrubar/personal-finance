import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { message } from 'antd';
import { UsersPage } from './UsersPage';
import { useUsers } from '../hooks/useUsers';
import { useDeleteUser } from '../hooks/useUserMutations';
import { answerConfirm, clickDelete } from '../test/confirmDelete';
import type { User } from '../models/user';

vi.mock('../hooks/useUsers');
vi.mock('../hooks/useUserMutations');
vi.mock('../data/loginDataSource.ts', () => ({
  protectedEndpoint: vi.fn().mockResolvedValue(undefined),
}));
// El formulario no se usa en estos tests y trae sus propias dependencias
vi.mock('../components/forms/UserForm.tsx', () => ({ UserForm: () => null }));

const user = (_id: string, name: string, role: User['role'] = 'user') =>
  ({ _id, name, role }) as User;

const mockUsers = (users: User[]) =>
  vi.mocked(useUsers).mockReturnValue({ users, loading: false, error: null });

const LocationProbe = () => <div data-testid="location">{useLocation().search}</div>;

const renderPage = (url = '/users') =>
  render(
    <MemoryRouter initialEntries={[url]}>
      <UsersPage />
      <LocationProbe />
    </MemoryRouter>
  );

const visibleNames = () =>
  [...document.querySelectorAll('tr.ant-table-row td:first-child')].map((td) => td.textContent);

describe('UsersPage', () => {
  const deleteUser = vi.fn();

  beforeEach(() => {
    vi.spyOn(console, 'log').mockImplementation(() => {});
    deleteUser.mockReset().mockResolvedValue(undefined);
    vi.mocked(useDeleteUser).mockReturnValue({ deleteUser, loading: false, error: null });
    mockUsers([user('u1', 'Inés', 'admin'), user('u2', 'Marta'), user('u3', 'Pablo')]);
  });

  it.each([
    ['', ['Inés', 'Marta', 'Pablo']],
    ['?q=ines', ['Inés']],
    ['?role=admin', ['Inés']],
    ['?role=user', ['Marta', 'Pablo']],
    ['?role=user&q=ines', []],
    ['?role=otro', ['Inés', 'Marta', 'Pablo']],
  ])('aplica los filtros de la URL: "%s"', (search, expected) => {
    renderPage(`/users${search}`);

    expect(visibleNames()).toEqual(expected);
  });

  it('muestra el rol de cada usuario', () => {
    renderPage();

    expect(screen.getByText('ADMIN')).toBeInTheDocument();
    expect(screen.getAllByText('USER')).toHaveLength(2);
  });

  it('cambiar el rol actualiza la tabla y la URL, y vuelve a la página 1', () => {
    renderPage('/users?page=2');

    fireEvent.click(screen.getByText('Admin'));

    expect(visibleNames()).toEqual(['Inés']);
    expect(screen.getByTestId('location').textContent).toBe('?role=admin');
  });

  it('limpiar quita los filtros', () => {
    renderPage('/users?role=admin&q=ines');

    fireEvent.click(screen.getByRole('button', { name: /clear filters/i }));

    expect(visibleNames()).toHaveLength(3);
    expect(screen.getByTestId('location').textContent).toBe('');
  });

  it('no borra si no se confirma', async () => {
    renderPage();

    clickDelete('Marta');
    expect(await screen.findByText('Delete user?')).toBeInTheDocument();
    await answerConfirm('No');

    expect(deleteUser).not.toHaveBeenCalled();
  });

  it('al borrar un usuario vuelve a pedir la lista', async () => {
    const success = vi.spyOn(message, 'success').mockReturnValue(undefined as never);
    renderPage();
    expect(useUsers).toHaveBeenLastCalledWith(0);

    clickDelete('Marta');
    await answerConfirm('Yes');

    await waitFor(() => expect(useUsers).toHaveBeenLastCalledWith(1));
    expect(deleteUser).toHaveBeenCalledWith('u2');
    expect(success).toHaveBeenCalled();
  });

  it('si falla el borrado muestra el error y no vuelve a pedir la lista', async () => {
    const error = vi.spyOn(message, 'error').mockReturnValue(undefined as never);
    deleteUser.mockRejectedValue(new Error('Sin permisos'));
    renderPage();

    clickDelete('Marta');
    await answerConfirm('Yes');

    await waitFor(() => expect(error).toHaveBeenCalledWith('Sin permisos'));
    expect(useUsers).toHaveBeenLastCalledWith(0);
  });
});
