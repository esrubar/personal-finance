import * as userDataSource from '../data/userDataSource';
import { useMutation } from './useMutation';

export function useUpdateUser() {
  const { mutate: updateUser, loading, error } = useMutation(userDataSource.updateUser);
  return { updateUser, loading, error };
}

export function useDeleteUser() {
  const { mutate: deleteUser, loading, error } = useMutation(userDataSource.deleteUser);
  return { deleteUser, loading, error };
}
