import { act, renderHook } from '@testing-library/react';
import { useMutation } from './useMutation';

describe('useMutation', () => {
  it('no ejecuta nada hasta llamar a mutate', () => {
    const mutationFn = vi.fn();

    const { result } = renderHook(() => useMutation(mutationFn));

    expect(mutationFn).not.toHaveBeenCalled();
    expect(result.current.loading).toBe(false);
    expect(result.current.error).toBeNull();
  });

  it('pasa los argumentos, devuelve el resultado y marca la carga mientras dura', async () => {
    let resolve!: (value: string) => void;
    const mutationFn = vi.fn<(id: string, amount: number) => Promise<string>>(
      () => new Promise((res) => (resolve = res))
    );
    const { result } = renderHook(() => useMutation(mutationFn));

    let promise!: Promise<string>;
    act(() => {
      promise = result.current.mutate('1', 20);
    });
    expect(result.current.loading).toBe(true);
    expect(mutationFn).toHaveBeenCalledWith('1', 20);

    await act(async () => resolve('guardado'));

    await expect(promise).resolves.toBe('guardado');
    expect(result.current.loading).toBe(false);
    expect(result.current.error).toBeNull();
  });

  it('guarda el error, lo relanza y deja de cargar', async () => {
    const failure = new Error('Sin permisos');
    const { result } = renderHook(() => useMutation(vi.fn().mockRejectedValue(failure)));

    await act(async () => {
      await expect(result.current.mutate()).rejects.toBe(failure);
    });

    expect(result.current.error).toBe(failure);
    expect(result.current.loading).toBe(false);
  });

  it('limpia el error anterior al reintentar', async () => {
    const mutationFn = vi
      .fn()
      .mockRejectedValueOnce(new Error('Network Error'))
      .mockResolvedValueOnce('guardado');
    const { result } = renderHook(() => useMutation(mutationFn));
    await act(async () => {
      await result.current.mutate().catch(() => {});
    });
    expect(result.current.error?.message).toBe('Network Error');

    await act(async () => {
      await result.current.mutate();
    });

    expect(result.current.error).toBeNull();
  });

  it('convierte en Error lo que no lo es, pero relanza el valor original', async () => {
    const { result } = renderHook(() => useMutation(vi.fn().mockRejectedValue('fallo')));

    await act(async () => {
      await expect(result.current.mutate()).rejects.toBe('fallo');
    });

    expect(result.current.error).toEqual(new Error('fallo'));
  });
});
