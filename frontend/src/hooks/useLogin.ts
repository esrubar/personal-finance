import * as loginDataSource from '../data/loginDataSource.ts';
import { useAuth } from './useAuth';
import { useMutation } from './useMutation';

export function useLogin() {
  const { setUser, setIsAuthenticated } = useAuth();

  const {
    mutate: login,
    loading,
    error,
  } = useMutation(async (values: { name: string; password: string }) => {
    const user = await loginDataSource.login(values);
    setUser(user);
    setIsAuthenticated(true);
    return user;
  });

  return { login, loading, error };
}

export function useLogout() {
  const { setUser, setIsAuthenticated } = useAuth();

  const {
    mutate: logout,
    loading,
    error,
  } = useMutation(async () => {
    await loginDataSource.logout();
    setUser(null);
    setIsAuthenticated(false);
  });

  return { logout, loading, error };
}
