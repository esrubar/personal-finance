import { act, renderHook } from '@testing-library/react';
import { useLogin, useLogout } from './useLogin';
import { useAuth } from './useAuth';
import * as loginDataSource from '../data/loginDataSource';
import type { MinimalUser } from '../models/user';

vi.mock('../data/loginDataSource');
vi.mock('./useAuth');

const setUser = vi.fn();
const setIsAuthenticated = vi.fn();
const user = { _id: '1', name: 'ana' } as unknown as MinimalUser;
const credentials = { name: 'ana', password: 'secreta' };

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(useAuth).mockReturnValue({
    user: null,
    isAuthenticated: false,
    setUser,
    setIsAuthenticated,
  });
});

describe('useLogin', () => {
  it('abre la sesión con el usuario que devuelve la API', async () => {
    vi.mocked(loginDataSource.login).mockResolvedValue(user);
    const { result } = renderHook(() => useLogin());

    await act(async () => {
      await expect(result.current.login(credentials)).resolves.toBe(user);
    });

    expect(loginDataSource.login).toHaveBeenCalledWith(credentials);
    expect(setUser).toHaveBeenCalledWith(user);
    expect(setIsAuthenticated).toHaveBeenCalledWith(true);
  });

  it('no toca la sesión si falla', async () => {
    vi.mocked(loginDataSource.login).mockRejectedValue(new Error('401'));
    const { result } = renderHook(() => useLogin());

    await act(async () => {
      await expect(result.current.login(credentials)).rejects.toThrow('401');
    });

    expect(setUser).not.toHaveBeenCalled();
    expect(setIsAuthenticated).not.toHaveBeenCalled();
  });
});

describe('useLogout', () => {
  it('cierra la sesión', async () => {
    const { result } = renderHook(() => useLogout());

    await act(async () => {
      await result.current.logout();
    });

    expect(setUser).toHaveBeenCalledWith(null);
    expect(setIsAuthenticated).toHaveBeenCalledWith(false);
  });

  it('mantiene la sesión si falla', async () => {
    vi.mocked(loginDataSource.logout).mockRejectedValue(new Error('Network Error'));
    const { result } = renderHook(() => useLogout());

    await act(async () => {
      await expect(result.current.logout()).rejects.toThrow('Network Error');
    });

    expect(setUser).not.toHaveBeenCalled();
    expect(setIsAuthenticated).not.toHaveBeenCalled();
  });
});
