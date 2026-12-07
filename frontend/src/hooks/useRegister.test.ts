import { act, renderHook } from '@testing-library/react';
import { useRegister } from './useRegister';
import * as registerDataSource from '../data/registerDataSource';

vi.mock('../data/registerDataSource');

const values = { name: 'ana', password: 'secreta' };

beforeEach(() => {
  vi.resetAllMocks();
});

describe('useRegister', () => {
  it('registra el usuario con los datos del formulario', async () => {
    vi.mocked(registerDataSource.register).mockResolvedValue(values);
    const { result } = renderHook(() => useRegister());

    await act(async () => {
      await result.current.register(values);
    });

    expect(registerDataSource.register).toHaveBeenCalledWith(values);
    expect(result.current.error).toBeNull();
  });

  it.each(['El nombre de usuario ya existe', 'La contraseña debe tener al menos 3 caracteres'])(
    'si falla, relanza el error y deja el mensaje "%s" en error',
    async (message) => {
      vi.mocked(registerDataSource.register).mockRejectedValue(new Error(message));
      const { result } = renderHook(() => useRegister());

      await act(async () => {
        await expect(result.current.register(values)).rejects.toThrow(message);
      });

      expect(result.current.error?.message).toBe(message);
    }
  );
});
