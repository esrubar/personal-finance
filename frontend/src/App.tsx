import React from 'react';
import { BrowserRouter as Router, Routes, Route } from 'react-router-dom';
import { CategoriesPage } from './pages/CategoriesPage';
import { UsersPage } from './pages/UsersPage';
import { OverviewPage } from './pages/OverviewPage';
import { IncomesPage } from './pages/IncomesPage';
import { ExpensesPage } from './pages/ExpensesPage';
import { CategoryBudgetsPage } from './pages/CategoryBudgetsPage';
import { BankTransactionsPage } from './pages/BankTransactionsPage';
import { MonthlyPlanPage } from './pages/MonthlyPlanPage';
import { LoginPage } from './pages/LoginPage.tsx';
import { PrivateRoute } from './components/PrivateRoute.tsx';
import { PublicRoute } from './components/PublicRoute.tsx';
import { MainLayout } from './components/MainLayout.tsx';
import { SavingProjectsPage } from './pages/SavingProjectsPage.tsx';
import { SavingEntryPage } from './pages/SavingEntryPage.tsx';
import { CategoryEntriesPage } from './pages/CategoryEntriesPage.tsx';
import { NotFoundPage } from './pages/NotFoundPage.tsx';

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
