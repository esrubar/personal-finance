import * as registerDataSource from '../data/registerDataSource.ts';
import { useMutation } from './useMutation';

export function useRegister() {
  const { mutate: register, loading, error } = useMutation(registerDataSource.register);
  return { register, loading, error };
}
