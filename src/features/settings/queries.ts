import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  DEFAULT_SETTINGS,
  type IProfile,
  type IUserSettings,
} from '../../server/domain/userSettings';
import { api } from '../../shared/api/client';
import { toast } from '../../shared/ui/toast';

export type { IUserSettings };

/** Что можно сохранить: любые настройки и часть профиля. */
export type TSettingsChange = Partial<Omit<IUserSettings, 'profile'>> & {
  profile?: Partial<IProfile>;
};

export const SETTINGS_KEY = ['me', 'settings'] as const;

/** Настройки и признак «уже загружены»: до загрузки уведомления не показываем, чтобы не мелькали значения по умолчанию. */
export function useSettingsState(): { settings: IUserSettings; ready: boolean } {
  const q = useQuery({
    queryKey: SETTINGS_KEY,
    queryFn: ({ signal }) =>
      api<{ settings: IUserSettings }>('/api/me/settings', { signal }).then((r) => r.settings),
    staleTime: Infinity,
    refetchInterval: false,
  });
  return { settings: q.data ?? DEFAULT_SETTINGS, ready: q.data !== undefined };
}

/** Настройки человека: помощник, сводка, название и логотип. Пока грузятся, работают значения по умолчанию. */
export const useSettings = (): IUserSettings => useSettingsState().settings;

export function useSaveSettings() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (patch: TSettingsChange) =>
      api<{ settings: IUserSettings }>('/api/me/settings', { method: 'PATCH', body: patch }).then(
        (r) => r.settings,
      ),
    onSuccess: (settings) => qc.setQueryData(SETTINGS_KEY, settings),
    onError: (err) => toast.show(err.message),
  });
}
