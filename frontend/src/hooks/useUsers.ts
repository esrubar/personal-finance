import { useState, useEffect } from 'react';
import * as userDataSource from '../data/userDataSource';
import type { User } from '../models/user';

export function useUsers(refreshKey?: number) {
  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);

  useEffect(() => {
    setLoading(true);
    userDataSource
      .getUsers()
      .then(setUsers)
      .catch(setError)
      .finally(() => setLoading(false));
  }, [refreshKey]);

  return { users, loading, error };
}
