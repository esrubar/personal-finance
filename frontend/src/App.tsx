import React, { lazy } from 'react';
import { BrowserRouter as Router, Routes, Route } from 'react-router-dom';
import { LoginPage } from './pages/LoginPage.tsx';
import { PrivateRoute } from './components/PrivateRoute.tsx';
import { PublicRoute } from './components/PublicRoute.tsx';
import { MainLayout } from './components/MainLayout.tsx';
import { NotFoundPage } from './pages/NotFoundPage.tsx';

// Las páginas privadas se descargan al visitarlas: así el login no carga los gráficos ni el resto
// de la app. El `Suspense` que muestra la espera está en `MainLayout`
const OverviewPage = lazy(() =>
  import('./pages/OverviewPage').then((m) => ({ default: m.OverviewPage }))
);
const MonthlyPlanPage = lazy(() =>
  import('./pages/MonthlyPlanPage').then((m) => ({ default: m.MonthlyPlanPage }))
);
const IncomesPage = lazy(() =>
  import('./pages/IncomesPage').then((m) => ({ default: m.IncomesPage }))
);
const ExpensesPage = lazy(() =>
  import('./pages/ExpensesPage').then((m) => ({ default: m.ExpensesPage }))
);
const SavingProjectsPage = lazy(() =>
  import('./pages/SavingProjectsPage').then((m) => ({ default: m.SavingProjectsPage }))
);
const CategoriesPage = lazy(() =>
  import('./pages/CategoriesPage').then((m) => ({ default: m.CategoriesPage }))
);
const TagsPage = lazy(() => import('./pages/TagsPage').then((m) => ({ default: m.TagsPage })));
const TagSummaryPage = lazy(() =>
  import('./pages/TagSummaryPage').then((m) => ({ default: m.TagSummaryPage }))
);
const CategoryBudgetsPage = lazy(() =>
  import('./pages/CategoryBudgetsPage').then((m) => ({ default: m.CategoryBudgetsPage }))
);
const BankTransactionsPage = lazy(() =>
  import('./pages/BankTransactionsPage').then((m) => ({ default: m.BankTransactionsPage }))
);
const SavingEntryPage = lazy(() =>
  import('./pages/SavingEntryPage').then((m) => ({ default: m.SavingEntryPage }))
);
const CategoryEntriesPage = lazy(() =>
  import('./pages/CategoryEntriesPage').then((m) => ({ default: m.CategoryEntriesPage }))
);
const UsersPage = lazy(() => import('./pages/UsersPage').then((m) => ({ default: m.UsersPage })));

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
          <Route path="/overview" element={<OverviewPage />} />
          <Route path="/monthly-plan" element={<MonthlyPlanPage />} />
          <Route path="/incomes" element={<IncomesPage />} />
          <Route path="/expenses" element={<ExpensesPage />} />
          <Route path="/saving-plans" element={<SavingProjectsPage />} />
          <Route path="/categories" element={<CategoriesPage />} />
          <Route path="/tags" element={<TagsPage />} />
          <Route path="/tags/:id" element={<TagSummaryPage />} />
          <Route path="/category-budgets" element={<CategoryBudgetsPage />} />
          <Route path="/upload-transactions" element={<BankTransactionsPage />} />
          <Route path="/entries/:id" element={<SavingEntryPage />} />
          <Route path="/category-entries/:id" element={<CategoryEntriesPage />} />

          {/* SOLO ADMIN */}
          <Route element={<PrivateRoute allowedRoles={['admin']} />}>
            <Route path="/users" element={<UsersPage />} />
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
