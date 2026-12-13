import { MOBILE_QUERY } from '../hooks/useIsMobile';

/** Simula una pantalla de móvil. Devuelve la función que restaura la de escritorio. */
export const mockMobileViewport = () => {
  const original = window.matchMedia;
  window.matchMedia = ((query: string) => ({
    ...original(query),
    matches: query === MOBILE_QUERY,
  })) as typeof window.matchMedia;
  return () => {
    window.matchMedia = original;
  };
};
