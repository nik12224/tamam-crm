import { lazy, Suspense } from 'react';
import { createBrowserRouter, Navigate, Outlet } from 'react-router';
import { useMe } from '../features/auth/queries';
import NotFoundPage from '../pages/NotFoundPage';
import PasswordSetupPage from '../pages/PasswordSetupPage';
import RouteErrorPage from '../pages/RouteErrorPage';
import Loading from '../shared/ui/Loading';
import LeadPanel from '../features/leads/panel/LeadPanel';
import NewLeadDialog from '../features/leads/ui/NewLeadDialog';
import ProjectPanel from '../features/projects/panel/ProjectPanel';
import ProjectDialog from '../features/projects/ui/ProjectDialog';
import AppShell from './layout/AppShell';

// Редкие экраны грузим лениво.
const BoardPage = lazy(() => import('../pages/BoardPage'));
const StagesPage = lazy(() => import('../pages/StagesPage'));
const DataPage = lazy(() => import('../pages/DataPage'));
const TodayPage = lazy(() => import('../pages/TodayPage'));
const LeadsPage = lazy(() => import('../pages/LeadsPage'));
const ProjectsPage = lazy(() => import('../pages/ProjectsPage'));
const SitesPage = lazy(() => import('../pages/SitesPage'));
const MorePage = lazy(() => import('../pages/MorePage'));
const AiPage = lazy(() => import('../pages/AiPage'));
const SettingsPage = lazy(() => import('../pages/SettingsPage'));
const ProfilePage = lazy(() => import('../pages/ProfilePage'));

function Root() {
  const me = useMe();
  // Пока не знаем, кто вошёл, и пока не заменён временный пароль, CRM и её данные не показываем.
  if (me.isPending) return <Loading />;
  if (me.data?.mustChange) return <PasswordSetupPage login={me.data.login} />;
  return (
    <AppShell>
      <Suspense fallback={<Loading />}>
        <Outlet />
      </Suspense>
      <LeadPanel />
      <ProjectPanel />
      <NewLeadDialog />
      <ProjectDialog />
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
        { path: 'stages', element: <StagesPage /> },
        { path: 'leads', element: <LeadsPage /> },
        // раздела «Жду ответа» больше нет: старые ссылки ведут в «Все лиды» с фильтром «Жду ответа»
        { path: 'waiting', element: <Navigate to="/leads?owner=client" replace /> },
        { path: 'projects', element: <ProjectsPage /> },
        { path: 'sites', element: <SitesPage /> },
        { path: 'data', element: <DataPage /> },
        { path: 'ai', element: <AiPage /> },
        { path: 'settings', element: <SettingsPage /> },
        { path: 'profile', element: <ProfilePage /> },
        { path: 'more', element: <MorePage /> },
        { path: '*', element: <NotFoundPage /> },
      ],
    },
  ],
  { basename: '/app' },
);
