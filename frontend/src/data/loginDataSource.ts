import axios from '../api/axios';
import type { MinimalUser } from '../models/user';

//const API_URL = '/api/auth/login';
const API_URL = '/login';
export const login = async (values: { name: string; password: string }): Promise<MinimalUser> => {
  const { data } = await axios.post<MinimalUser>(API_URL, values, {
    withCredentials: true,
  });
  return data;
};

export const protectedEndpoint = async () => {
  const { data } = await axios.post('/protected', {
    withCredentials: true,
  });
  return data;
};

/** Usuario de la sesión abierta. Falla si no hay sesión. */
export const getMe = async (): Promise<MinimalUser> => {
  const { data } = await axios.get<{ authenticated: boolean; user: MinimalUser }>('/api/auth/me', {
    withCredentials: true,
  });
  return data.user;
};

export const logout = async () => {
  await axios.post('/logout', {});
};
