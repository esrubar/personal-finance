import { matchPath } from 'react-router-dom';
import { lazyPage, type LazyPage } from '../utils/lazyPage';

interface PrivatePage {
  path: string;
  Page: LazyPage;
  adminOnly?: boolean;
}

// Las páginas privadas se descargan al visitarlas: así el login no carga los gráficos ni el resto
// de la app. El `Suspense` que muestra la espera está en `MainLayout`
export const privatePages: PrivatePage[] = [
  {
    path: '/overview',
    Page: lazyPage(() => import('./OverviewPage').then((m) => m.OverviewPage)),
  },
  {
    path: '/monthly-plan',
    Page: lazyPage(() => import('./MonthlyPlanPage').then((m) => m.MonthlyPlanPage)),
  },
  {
    path: '/incomes',
    Page: lazyPage(() => import('./IncomesPage').then((m) => m.IncomesPage)),
  },
  {
    path: '/expenses',
    Page: lazyPage(() => import('./ExpensesPage').then((m) => m.ExpensesPage)),
  },
  {
    path: '/saving-plans',
    Page: lazyPage(() => import('./SavingProjectsPage').then((m) => m.SavingProjectsPage)),
  },
  {
    path: '/categories',
    Page: lazyPage(() => import('./CategoriesPage').then((m) => m.CategoriesPage)),
  },
  {
    path: '/tags',
    Page: lazyPage(() => import('./TagsPage').then((m) => m.TagsPage)),
  },
  {
    path: '/tags/:id',
    Page: lazyPage(() => import('./TagSummaryPage').then((m) => m.TagSummaryPage)),
  },
  {
    path: '/category-budgets',
    Page: lazyPage(() => import('./CategoryBudgetsPage').then((m) => m.CategoryBudgetsPage)),
  },
  {
    path: '/upload-transactions',
    Page: lazyPage(() => import('./BankTransactionsPage').then((m) => m.BankTransactionsPage)),
  },
  {
    path: '/entries/:id',
    Page: lazyPage(() => import('./SavingEntryPage').then((m) => m.SavingEntryPage)),
  },
  {
    path: '/category-entries/:id',
    Page: lazyPage(() => import('./CategoryEntriesPage').then((m) => m.CategoryEntriesPage)),
  },
  {
    path: '/users',
    Page: lazyPage(() => import('./UsersPage').then((m) => m.UsersPage)),
    adminOnly: true,
  },
];

/** Descarga la página privada de esa URL. Si no corresponde a ninguna, no hace nada. */
export const preloadPage = async (pathname: string): Promise<void> => {
  await privatePages.find(({ path }) => matchPath(path, pathname))?.Page.preload();
};
