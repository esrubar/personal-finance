const STORAGE_KEY = 'stale-chunk-reload-at';
const RETRY_AFTER_MS = 10_000;

/**
 * Tras un despliegue, una pestaña ya abierta pide ficheros de páginas que ya no existen. Vite avisa
 * con `vite:preloadError` y aquí se recarga para coger la versión nueva. Si vuelve a fallar a los
 * pocos segundos no se recarga otra vez, para no entrar en un bucle (p. ej. sin conexión).
 */
export const reloadOnStaleChunk = (reload: () => void = () => window.location.reload()) => {
  window.addEventListener('vite:preloadError', () => {
    const lastReload = Number(sessionStorage.getItem(STORAGE_KEY) ?? 0);
    if (Date.now() - lastReload < RETRY_AFTER_MS) return;
    sessionStorage.setItem(STORAGE_KEY, String(Date.now()));
    reload();
  });
};
