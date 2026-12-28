import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef } from 'react';
import { api } from '../../shared/api/client';
import { SETTINGS_KEY, useSettingsState, type IUserSettings } from './queries';

/**
 * Сообщает серверу часовой пояс этого устройства: по нему бот присылает сводку и напоминания вовремя.
 * Один раз за открытие CRM, иначе два устройства в разных поясах переписывали бы его по кругу.
 */
export function useTimeZoneSync(): void {
  const qc = useQueryClient();
  const { settings, ready } = useSettingsState();
  const sent = useRef(false);
  const { mutate } = useMutation({
    mutationFn: (tz: string) =>
      api<{ settings: IUserSettings }>('/api/me/settings', { method: 'PATCH', body: { tz } }),
    onSuccess: (r) => qc.setQueryData(SETTINGS_KEY, r.settings),
  });
  useEffect(() => {
    if (!ready || sent.current) return;
    sent.current = true;
    const { timeZone } = Intl.DateTimeFormat().resolvedOptions();
    if (timeZone && timeZone !== settings.tz) mutate(timeZone);
  }, [ready, settings.tz, mutate]);
}
