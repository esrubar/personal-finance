import { preloadPage, privatePages } from './privatePages';

describe('preloadPage', () => {
  beforeEach(() => {
    // Sin descargar las páginas de verdad: solo interesa cuál se elige
    privatePages.forEach(({ Page }) => vi.spyOn(Page, 'preload').mockResolvedValue());
  });

  afterEach(() => void vi.restoreAllMocks());

  const preloaded = () =>
    privatePages.filter(({ Page }) => vi.mocked(Page.preload).mock.calls.length).map((p) => p.path);

  it.each([
    ['/overview', '/overview'],
    ['/overview/', '/overview'],
    ['/tags', '/tags'],
    ['/tags/abc123', '/tags/:id'],
    ['/entries/abc123', '/entries/:id'],
    ['/category-entries/abc123', '/category-entries/:id'],
  ])('en %s descarga solo la página de %s', async (pathname, path) => {
    await preloadPage(pathname);

    expect(preloaded()).toEqual([path]);
  });

  it.each(['/', '/no-existe'])('en %s no descarga nada', async (pathname) => {
    await preloadPage(pathname);

    expect(preloaded()).toEqual([]);
  });

  it('avisa a quien la llama si falla la descarga', async () => {
    const overview = privatePages.find(({ path }) => path === '/overview')!;
    vi.mocked(overview.Page.preload).mockRejectedValue(new Error('sin conexión'));

    await expect(preloadPage('/overview')).rejects.toThrow('sin conexión');
  });
});
