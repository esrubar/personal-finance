import { act, renderHook, waitFor } from '@testing-library/react';
import { deferred } from '../test/deferred';
import { useQuery } from './useQuery';

type Fetcher = (signal: AbortSignal) => Promise<string>;

describe('useQuery', () => {
  it('devuelve los datos iniciales mientras carga y luego la respuesta', async () => {
    const fetcher = vi.fn().mockResolvedValue(['a']);

    const { result } = renderHook(() => useQuery<string[]>(fetcher, { initialData: [] }));

    expect(result.current).toEqual({ data: [], loading: true, error: null });
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current).toEqual({ data: ['a'], loading: false, error: null });
    // Aunque `initialData` sea un array nuevo en cada render, no se repite la petición
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it('descarta la respuesta de una petición anterior que llega tarde', async () => {
    const slow = deferred<string>();
    const fast = deferred<string>();
    const first = vi.fn<Fetcher>(() => slow.promise);
    const second = vi.fn<Fetcher>(() => fast.promise);

    const { result, rerender } = renderHook(
      ({ fetcher }) => useQuery(fetcher, { initialData: '' }),
      { initialProps: { fetcher: first } }
    );
    rerender({ fetcher: second });
    expect(first.mock.calls[0][0].aborted).toBe(true);

    await act(async () => fast.resolve('reciente'));
    await act(async () => slow.resolve('antigua'));

    expect(result.current.data).toBe('reciente');
    expect(result.current.loading).toBe(false);
  });

  it('expone el error y lo limpia al volver a pedir los datos', async () => {
    const retry = deferred<string>();
    const fetcher = vi
      .fn()
      .mockRejectedValueOnce(new Error('Network Error'))
      .mockReturnValueOnce(retry.promise);

    const { result, rerender } = renderHook(
      ({ refreshKey }) => useQuery(fetcher, { initialData: '', refreshKey }),
      { initialProps: { refreshKey: 0 } }
    );
    await waitFor(() => expect(result.current.error?.message).toBe('Network Error'));
    expect(result.current.loading).toBe(false);

    rerender({ refreshKey: 1 });
    expect(result.current.error).toBeNull();
    expect(result.current.loading).toBe(true);

    await act(async () => retry.resolve('datos'));
    expect(result.current.data).toBe('datos');
  });

  it('con enabled a false no pide nada ni se queda cargando', async () => {
    const fetcher = vi.fn().mockResolvedValue('datos');

    const { result, rerender } = renderHook(
      ({ enabled }) => useQuery(fetcher, { initialData: '', enabled }),
      { initialProps: { enabled: false } }
    );
    expect(fetcher).not.toHaveBeenCalled();
    expect(result.current.loading).toBe(false);

    rerender({ enabled: true });

    await waitFor(() => expect(result.current.data).toBe('datos'));
  });

  it('al desactivarse a mitad de una petición deja de cargar y descarta la respuesta', async () => {
    const pending = deferred<string>();
    const fetcher = vi.fn().mockReturnValue(pending.promise);

    const { result, rerender } = renderHook(
      ({ enabled }) => useQuery(fetcher, { initialData: 'inicial', enabled }),
      { initialProps: { enabled: true } }
    );
    rerender({ enabled: false });
    expect(result.current.loading).toBe(false);

    await act(async () => pending.resolve('tarde'));

    expect(result.current.data).toBe('inicial');
  });

  it('aborta la petición al desmontar', () => {
    const fetcher = vi.fn<Fetcher>(() => new Promise(() => {}));

    const { unmount } = renderHook(() => useQuery(fetcher, { initialData: '' }));
    unmount();

    expect(fetcher.mock.calls[0][0].aborted).toBe(true);
  });
});
