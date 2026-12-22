import React, { useState, useEffect, useRef, type ReactNode } from 'react';
import { message } from 'antd';
import { onSessionExpired } from '../api/axios';
import * as loginDataSource from '../data/loginDataSource.ts';
import type { MinimalUser } from '../models/user';
import { preloadPage } from '../pages/privatePages';
import { AuthContext } from './AuthContext';

// Si falla la descarga se sigue adelante: la página se vuelve a pedir al abrirla
const tryPreloadPage = (pathname: string) => preloadPage(pathname).catch(() => {});

export const AuthProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<MinimalUser | null>(null);
  const [isAuthenticated, setIsAuthenticated] = useState<boolean | null>(null);

  useEffect(() => {
    // Al montar la app, verificamos si hay una sesión activa ejecutando /me
    const initAuth = async () => {
      // La página se descarga a la vez que se comprueba la sesión, para que al abrirla ya esté y no
      // se muestre la espera del `Suspense` (ver `lazyPage`)
      const { pathname } = window.location;
      const currentPage = tryPreloadPage(pathname);
      try {
        const userData = await loginDataSource.getMe();
        // Con sesión, `/` redirige al resumen. No se descarga antes porque sin sesión es el login
        await (pathname === '/' ? tryPreloadPage('/overview') : currentPage);
        setUser(userData);
        setIsAuthenticated(true);
      } catch {
        setUser(null);
        setIsAuthenticated(false);
      }
    };

    initAuth();
  }, []);

  // Copia del estado que el aviso de sesión caducada puede leer y cambiar en el momento, sin
  // esperar a un render: así, si fallan varias peticiones a la vez, solo la primera cierra la sesión.
  const isAuthenticatedRef = useRef(isAuthenticated);
  useEffect(() => {
    isAuthenticatedRef.current = isAuthenticated;
  }, [isAuthenticated]);

  useEffect(
    () =>
      onSessionExpired(() => {
        if (!isAuthenticatedRef.current) return;
        isAuthenticatedRef.current = false;
        setUser(null);
        setIsAuthenticated(false); // PrivateRoute redirige al login
        message.info('Tu sesión ha caducado');
      }),
    []
  );

  return (
    <AuthContext.Provider value={{ user, isAuthenticated, setUser, setIsAuthenticated }}>
      {children}
    </AuthContext.Provider>
  );
};
