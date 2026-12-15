import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { RouterProvider } from 'react-router';
import { ApiError } from '../shared/api/errors';
import '../shared/styles/global.css';
import { router } from './router';
import { HTTP_STATUS } from '../shared/config/http';
import { READ_RETRIES } from '../shared/config/ui';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 20_000,
      refetchInterval: 20_000, // как старая CRM: подтягиваем изменения с другого устройства
      // повторяем только чтение и только временные сбои
      retry: (n, err) =>
        n < READ_RETRIES &&
        (!(err instanceof ApiError) || err.status === 0 || err.status >= HTTP_STATUS.SERVER_ERROR),
    },
    mutations: { retry: false },
  },
});

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  </StrictMode>,
);
