import { Navigate, Outlet } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';

export const PublicRoute = () => {
  const { isAuthenticated } = useAuth();

  if (isAuthenticated === null) return <div>Cargando...</div>;
  return isAuthenticated ? <Navigate to="/overview" replace /> : <Outlet />;
};
