import { lazy, Suspense } from 'react';
import { createBrowserRouter, Outlet } from 'react-router';
import { BoardPage, LeadsPage, TodayPage, WaitingPage } from '../pages/leadPages';
import { NotFoundPage, RouteErrorPage } from '../pages/ErrorPages';
import { Loading } from '../shared/ui/State';
import { AppShell } from './layout/AppShell';

// Редкие экраны грузим лениво.
const SitesPage = lazy(() => import('../pages/SitesPage'));
const MorePage = lazy(() => import('../pages/MorePage'));

function Root() {
  return (
    <AppShell>
      <Suspense fallback={<Loading />}>
        <Outlet />
      </Suspense>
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
