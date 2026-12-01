import { act, renderHook, waitFor } from '@testing-library/react';
import { usePaginatedList } from './usePaginatedList';

type Params = { page: number };

/** Promesa que se resuelve o rechaza a mano desde el test. */
const deferred = <T>() => {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
};

const page1: Params = { page: 1 };
const page2: Params = { page: 2 };

describe('usePaginatedList', () => {
  it('empieza cargando y luego devuelve los datos', async () => {
    const fetcher = vi.fn().mockResolvedValue('datos');

    const { result } = renderHook(() => usePaginatedList(fetcher, page1));

    expect(result.current.loading).toBe(true);
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.data).toBe('datos');
    expect(result.current.error).toBeNull();
    expect(fetcher).toHaveBeenCalledWith(page1, expect.any(AbortSignal));
  });

  it('descarta la respuesta de una petición anterior que llega tarde', async () => {
    const slow = deferred<string>();
    const fast = deferred<string>();
    const fetcher = vi.fn().mockReturnValueOnce(slow.promise).mockReturnValueOnce(fast.promise);

    const { result, rerender } = renderHook(({ params }) => usePaginatedList(fetcher, params), {
      initialProps: { params: page1 },
    });
    const firstSignal: AbortSignal = fetcher.mock.calls[0][1];

    rerender({ params: page2 });
    expect(firstSignal.aborted).toBe(true);

    await act(async () => fast.resolve('página 2'));
    await act(async () => slow.resolve('página 1'));

    expect(result.current.data).toBe('página 2');
    expect(result.current.loading).toBe(false);
  });

  it('ignora el error de una petición cancelada', async () => {
    const cancelled = deferred<string>();
    const fetcher = vi
      .fn()
      .mockReturnValueOnce(cancelled.promise)
      .mockResolvedValueOnce('página 2');

    const { result, rerender } = renderHook(({ params }) => usePaginatedList(fetcher, params), {
      initialProps: { params: page1 },
    });
    rerender({ params: page2 });
    await act(async () => cancelled.reject(new Error('canceled')));

    await waitFor(() => expect(result.current.data).toBe('página 2'));
    expect(result.current.error).toBeNull();
  });

  it('expone el error y lo limpia en la siguiente petición correcta', async () => {
    const fetcher = vi
      .fn()
      .mockRejectedValueOnce(new Error('Network Error'))
      .mockResolvedValueOnce('datos');

    const { result, rerender } = renderHook(({ key }) => usePaginatedList(fetcher, page1, key), {
      initialProps: { key: 0 },
    });
    await waitFor(() => expect(result.current.error?.message).toBe('Network Error'));

    rerender({ key: 1 });

    await waitFor(() => expect(result.current.data).toBe('datos'));
    expect(result.current.error).toBeNull();
  });

  it('mantiene los datos anteriores mientras carga la siguiente página', async () => {
    const next = deferred<string>();
    const fetcher = vi.fn().mockResolvedValueOnce('página 1').mockReturnValueOnce(next.promise);

    const { result, rerender } = renderHook(({ params }) => usePaginatedList(fetcher, params), {
      initialProps: { params: page1 },
    });
    await waitFor(() => expect(result.current.data).toBe('página 1'));

    rerender({ params: page2 });

    expect(result.current.loading).toBe(true);
    expect(result.current.data).toBe('página 1');
    await act(async () => next.resolve('página 2'));
    expect(result.current.data).toBe('página 2');
  });

  it('no vuelve a pedir si params mantiene la misma referencia', async () => {
    const fetcher = vi.fn().mockResolvedValue('datos');

    const { rerender } = renderHook(() => usePaginatedList(fetcher, page1));
    await waitFor(() => expect(fetcher).toHaveBeenCalledTimes(1));
    rerender();

    expect(fetcher).toHaveBeenCalledTimes(1);
  });
});
