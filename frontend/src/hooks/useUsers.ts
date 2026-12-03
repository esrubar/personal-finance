import * as userDataSource from '../data/userDataSource';
import type { User } from '../models/user';
import { useQuery } from './useQuery';

export function useUsers(refreshKey?: number) {
  const {
    data: users,
    loading,
    error,
  } = useQuery<User[]>(userDataSource.getUsers, { initialData: [], refreshKey });
  return { users, loading, error };
}
