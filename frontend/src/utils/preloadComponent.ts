import { useEffect, useState, type ComponentType } from 'react';

interface PreloadedComponent<P> {
  /** Sin definir mientras se descarga y también si la descarga ha fallado. */
  Component: ComponentType<P> | undefined;
  loading: boolean;
}

/**
 * Empieza a descargar un componente en el momento y devuelve un hook para usarlo cuando esté. Así,
 * quien lo usa puede mostrar lo demás mientras tanto y avisar si falla.
 *
 * No usa `Suspense` porque React tarda 300 ms en sustituir un fallback que ya ha mostrado (ver
 * `lazyPage`). Si la descarga falla, se vuelve a pedir la próxima vez que se monte.
 */
export const preloadComponent = <P>(load: () => Promise<ComponentType<P>>) => {
  let loaded: ComponentType<P> | undefined;
  let pending: Promise<ComponentType<P>> | undefined;

  const loadOnce = () => {
    pending ??= load().then(
      (component) => (loaded = component),
      (error) => {
        pending = undefined;
        throw error;
      }
    );
    return pending;
  };

  // El fallo lo trata el hook al montarse
  loadOnce().catch(() => {});

  return function usePreloadedComponent(): PreloadedComponent<P> {
    const [Component, setComponent] = useState(() => loaded);
    const [failed, setFailed] = useState(false);

    useEffect(() => {
      if (Component) return;
      let active = true;
      loadOnce().then(
        (component) => active && setComponent(() => component),
        () => active && setFailed(true)
      );
      return () => {
        active = false;
      };
    }, [Component]);

    return { Component, loading: !Component && !failed };
  };
};
