import { reloadOnStaleChunk } from './reloadOnStaleChunk';

const failChunk = () => window.dispatchEvent(new Event('vite:preloadError'));

describe('reloadOnStaleChunk', () => {
  const reload = vi.fn();

  beforeAll(() => reloadOnStaleChunk(reload));

  beforeEach(() => {
    vi.useFakeTimers();
    sessionStorage.clear();
    reload.mockReset();
  });

  afterEach(() => void vi.useRealTimers());

  it('recarga una sola vez si la página sigue sin poder descargarse', () => {
    failChunk();
    failChunk();

    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('vuelve a recargar si el fallo es de un despliegue posterior', () => {
    failChunk();
    vi.advanceTimersByTime(60_000);
    failChunk();

    expect(reload).toHaveBeenCalledTimes(2);
  });
});
