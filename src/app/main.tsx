import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { RouterProvider } from 'react-router';
import { ApiError } from '../shared/api/errors';
import { inTelegram, startTelegram } from '../shared/lib/telegram';
import '../shared/styles/global.css';
import { router } from './router';
import { HTTP_STATUS } from '../shared/config/http';
import { DATA_FALLBACK_REFETCH_MS, READ_RETRIES } from '../shared/config/ui';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 20_000,
      // Изменения с другого устройства приносит живое обновление (features/live): оно опрашивает
      // только счётчик изменений. Полный перезапрос здесь лишь запасной, на случай пропуска.
      refetchInterval: DATA_FALLBACK_REFETCH_MS,
      refetchIntervalInBackground: false,
      // повторяем только чтение и только временные сбои
      retry: (n, err) =>
        n < READ_RETRIES &&
        (!(err instanceof ApiError) || err.status === 0 || err.status >= HTTP_STATUS.SERVER_ERROR),
    },
    mutations: { retry: false },
  },
});

const render = () =>
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <QueryClientProvider client={queryClient}>
        <RouterProvider router={router} />
      </QueryClientProvider>
    </StrictMode>,
  );

// внутри Telegram сначала узнаём его тему, чтобы экран не мигнул другим цветом
if (inTelegram()) void startTelegram().then(render);
else render();
