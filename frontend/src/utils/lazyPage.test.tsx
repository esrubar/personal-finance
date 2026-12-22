import { Suspense, useState } from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { lazyPage, type LazyPage } from './lazyPage';

const Content = () => {
  const [count, setCount] = useState(0);
  return <button onClick={() => setCount(count + 1)}>visitas: {count}</button>;
};

const app = (Page: LazyPage) => (
  <Suspense fallback={<p>cargando</p>}>
    <Page />
  </Suspense>
);

describe('lazyPage', () => {
  it('sin precargar, muestra la espera mientras se descarga', async () => {
    render(app(lazyPage(async () => Content)));

    expect(screen.getByText('cargando')).toBeInTheDocument();
    expect(await screen.findByText('visitas: 0')).toBeInTheDocument();
    expect(screen.queryByText('cargando')).not.toBeInTheDocument();
  });

  it('precargada, se pinta en el primer render y no se vuelve a descargar', async () => {
    const load = vi.fn(async () => Content);
    const Page = lazyPage(load);
    await Page.preload();

    render(app(Page));

    expect(screen.getByText('visitas: 0')).toBeInTheDocument();
    expect(screen.queryByText('cargando')).not.toBeInTheDocument();
    expect(load).toHaveBeenCalledOnce();
  });

  it('conserva el estado de la página al volver a pintarla', async () => {
    const Page = lazyPage(async () => Content);
    const { rerender } = render(app(Page));
    await userEvent.click(await screen.findByText('visitas: 0'));

    await Page.preload();
    rerender(app(Page));

    expect(screen.getByText('visitas: 1')).toBeInTheDocument();
  });

  it('si falla la precarga, la vuelve a pedir al abrir la página', async () => {
    const load = vi.fn(async () => Content);
    load.mockRejectedValueOnce(new Error('sin conexión'));
    const Page = lazyPage(load);
    await expect(Page.preload()).rejects.toThrow('sin conexión');

    render(app(Page));

    expect(screen.getByText('cargando')).toBeInTheDocument();
    expect(await screen.findByText('visitas: 0')).toBeInTheDocument();
    expect(load).toHaveBeenCalledTimes(2);
  });
});
