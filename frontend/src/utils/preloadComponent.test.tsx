import { act, render, screen } from '@testing-library/react';
import type { ComponentType } from 'react';
import { preloadComponent } from './preloadComponent';

const Chart = ({ title }: { title: string }) => <p>gráfico: {title}</p>;

const pageWith = (load: () => Promise<ComponentType<{ title: string }>>) => {
  const useChart = preloadComponent(load);
  return function Page() {
    const { Component, loading } = useChart();
    if (loading) return <p>cargando</p>;
    return Component ? <Component title="2026" /> : <p>error</p>;
  };
};

describe('preloadComponent', () => {
  it('empieza la descarga sin esperar a que se monte', () => {
    const load = vi.fn(async () => Chart);

    pageWith(load);

    expect(load).toHaveBeenCalledOnce();
  });

  it('indica que está cargando y luego da el componente, con una sola descarga', async () => {
    const load = vi.fn(async () => Chart);
    const Page = pageWith(load);

    render(<Page />);

    expect(screen.getByText('cargando')).toBeInTheDocument();
    expect(await screen.findByText('gráfico: 2026')).toBeInTheDocument();
    expect(load).toHaveBeenCalledOnce();
  });

  it('si ya está descargado, lo da en el primer render', async () => {
    const Page = pageWith(async () => Chart);
    await act(async () => {});

    render(<Page />);

    expect(screen.getByText('gráfico: 2026')).toBeInTheDocument();
  });

  it('si falla mientras se muestra, deja de cargar y no da el componente', async () => {
    const Page = pageWith(() => Promise.reject(new Error('sin conexión')));

    render(<Page />);

    expect(await screen.findByText('error')).toBeInTheDocument();
  });

  it('si falló, lo vuelve a pedir al montarse de nuevo', async () => {
    const load = vi.fn(async () => Chart);
    load.mockRejectedValueOnce(new Error('sin conexión'));
    const Page = pageWith(load);
    const { unmount } = render(<Page />);
    await screen.findByText('error');
    unmount();

    render(<Page />);

    expect(await screen.findByText('gráfico: 2026')).toBeInTheDocument();
    expect(load).toHaveBeenCalledTimes(2);
  });
});
