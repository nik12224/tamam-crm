import { lazy, Suspense } from 'react';
import { createBrowserRouter, Navigate, Outlet } from 'react-router';
import NotFoundPage from '../pages/NotFoundPage';
import RouteErrorPage from '../pages/RouteErrorPage';
import Loading from '../shared/ui/Loading';
import LeadPanel from '../features/leads/panel/LeadPanel';
import NewLeadDialog from '../features/leads/ui/NewLeadDialog';
import AppShell from './layout/AppShell';

// Редкие экраны грузим лениво.
const BoardPage = lazy(() => import('../pages/BoardPage'));
const DataPage = lazy(() => import('../pages/DataPage'));
const TodayPage = lazy(() => import('../pages/TodayPage'));
const LeadsPage = lazy(() => import('../pages/LeadsPage'));
const SitesPage = lazy(() => import('../pages/SitesPage'));
const MorePage = lazy(() => import('../pages/MorePage'));

function Root() {
  return (
    <AppShell>
      <Suspense fallback={<Loading />}>
        <Outlet />
      </Suspense>
      <LeadPanel />
      <NewLeadDialog />
    </AppShell>
  );
}

export const router = createBrowserRouter(
  [
    {
      element: <Root />,
      errorElement: <RouteErrorPage />,
      children: [
        { index: true, element: <TodayPage /> },
        { path: 'board', element: <BoardPage /> },
        { path: 'leads', element: <LeadsPage /> },
        // раздела «Жду ответа» больше нет: старые ссылки ведут в «Все лиды» с фильтром «Жду ответа»
        { path: 'waiting', element: <Navigate to="/leads?owner=client" replace /> },
        { path: 'sites', element: <SitesPage /> },
        { path: 'data', element: <DataPage /> },
        { path: 'more', element: <MorePage /> },
        { path: '*', element: <NotFoundPage /> },
      ],
    },
  ],
  { basename: '/app' },
);
