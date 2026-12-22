import React from 'react';
import { BrowserRouter as Router, Routes, Route } from 'react-router-dom';
import { LoginPage } from './pages/LoginPage.tsx';
import { PrivateRoute } from './components/PrivateRoute.tsx';
import { PublicRoute } from './components/PublicRoute.tsx';
import { MainLayout } from './components/MainLayout.tsx';
import { NotFoundPage } from './pages/NotFoundPage.tsx';
import { privatePages } from './pages/privatePages.ts';

const pageRoutes = (pages: typeof privatePages) =>
  pages.map(({ path, Page }) => <Route key={path} path={path} element={<Page />} />);

export const AppRoutes: React.FC = () => {
  return (
    <Routes>
      {/* PUBLIC */}
      <Route element={<PublicRoute />}>
        <Route path="/" element={<LoginPage />} />
      </Route>

      {/* PRIVATE */}
      <Route element={<PrivateRoute />}>
        <Route element={<MainLayout />}>
          {pageRoutes(privatePages.filter(({ adminOnly }) => !adminOnly))}

          {/* SOLO ADMIN */}
          <Route element={<PrivateRoute allowedRoles={['admin']} />}>
            {pageRoutes(privatePages.filter(({ adminOnly }) => adminOnly))}
          </Route>

          {/* 404: cualquier otra ruta */}
          <Route path="*" element={<NotFoundPage />} />
        </Route>
      </Route>
    </Routes>
  );
};

const App: React.FC = () => {
  return (
    <Router>
      <AppRoutes />
    </Router>
  );
};

export default App;
