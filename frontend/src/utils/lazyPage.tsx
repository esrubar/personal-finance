import { lazy, useState, type ComponentType } from 'react';

export type LazyPage = ComponentType & {
  /** Descarga la página sin pintarla. Si falla, se vuelve a pedir la próxima vez. */
  preload: () => Promise<void>;
};

/**
 * Como `lazy`, pero la página se puede precargar. Si al montarla ya está descargada se pinta
 * directamente, sin pasar por `Suspense`: aunque el fichero esté en caché, React tarda 300 ms en
 * sustituir un fallback que ya ha mostrado, y hasta entonces la página no pide sus datos.
 */
export const lazyPage = (load: () => Promise<ComponentType>): LazyPage => {
  let loaded: ComponentType | undefined;

  const loadPage = async () => {
    loaded ??= await load();
    return { default: loaded };
  };

  const Lazy = lazy(loadPage);

  const Page = () => {
    // Se decide al montar: cambiar de `Lazy` a la página en otro render la remontaría y perdería
    // su estado
    const [Component] = useState<ComponentType>(() => loaded ?? Lazy);
    return <Component />;
  };

  return Object.assign(Page, {
    preload: async () => {
      await loadPage();
    },
  });
};
