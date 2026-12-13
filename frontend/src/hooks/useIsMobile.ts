import { useSyncExternalStore } from 'react';

/** Mismo corte que las reglas para móvil de `index.css`. */
export const MOBILE_QUERY = '(max-width: 767px)';

const subscribe = (onChange: () => void) => {
  const query = window.matchMedia(MOBILE_QUERY);
  query.addEventListener('change', onChange);
  return () => query.removeEventListener('change', onChange);
};

const isMobileNow = () => window.matchMedia(MOBILE_QUERY).matches;

/** `true` en pantallas de móvil; cambia al girar el dispositivo o redimensionar la ventana. */
export const useIsMobile = () => useSyncExternalStore(subscribe, isMobileNow);
