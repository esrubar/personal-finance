import { createContext, type Dispatch, type SetStateAction } from 'react';
import type { MinimalUser } from '../models/user';

// Va aparte de `AuthProvider.tsx` para que ese fichero solo exporte componentes (fast refresh).
export interface AuthContextType {
  user: MinimalUser | null;
  isAuthenticated: boolean | null; // null = cargando estado inicial, true = logueado, false = no logueado
  setUser: Dispatch<SetStateAction<MinimalUser | null>>;
  setIsAuthenticated: Dispatch<SetStateAction<boolean | null>>;
}

export const AuthContext = createContext<AuthContextType | undefined>(undefined);
