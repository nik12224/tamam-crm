import { lazy, Suspense } from 'react';
import { createBrowserRouter, Outlet } from 'react-router';
import BoardPage from '../pages/BoardPage';
import NotFoundPage from '../pages/NotFoundPage';
import RouteErrorPage from '../pages/RouteErrorPage';
import Loading from '../shared/ui/Loading';
import LeadPanel from '../features/leads/panel/LeadPanel';
import AppShell from './layout/AppShell';

// Редкие экраны грузим лениво.
const TodayPage = lazy(() => import('../pages/TodayPage'));
const LeadsPage = lazy(() => import('../pages/LeadsPage'));
const WaitingPage = lazy(() => import('../pages/WaitingPage'));
const SitesPage = lazy(() => import('../pages/SitesPage'));
const MorePage = lazy(() => import('../pages/MorePage'));

function Root() {
  return (
    <AppShell>
      <Suspense fallback={<Loading />}>
        <Outlet />
      </Suspense>
      <LeadPanel />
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
        { path: 'waiting', element: <WaitingPage /> },
        { path: 'sites', element: <SitesPage /> },
        { path: 'more', element: <MorePage /> },
        { path: '*', element: <NotFoundPage /> },
      ],
    },
  ],
  { basename: '/app' },
);
