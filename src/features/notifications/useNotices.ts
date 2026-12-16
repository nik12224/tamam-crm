import { useEffect, useMemo, useState } from 'react';
import { MS_PER_MINUTE } from '../../shared/config/time';
import { useLeads } from '../leads/queries';
import { useSettingsState } from '../settings/queries';
import { buildNotices } from './engine';
import { useNoticeState } from './noticeState';

const TICK_MS = MS_PER_MINUTE / 2;

/** Уведомления помощника: список, что не прочитано, и действия «прочитано». */
export function useNotices() {
  const { data } = useLeads();
  const { settings, ready: settingsReady } = useSettingsState();
  const state = useNoticeState();
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), TICK_MS);
    return () => clearInterval(t);
  }, []);
  const ready = settingsReady && state.ready;
  const notices = useMemo(
    () => (ready ? buildNotices(data ?? [], now, settings) : []),
    [data, now, settings, ready],
  );
  const unread = notices.filter((n) => !state.read.has(n.id));
  return {
    notices,
    unread,
    read: state.read,
    popped: state.popped,
    assistant: settings.assistantName,
    markRead: state.markRead,
    markAllRead: () => state.markRead(notices.map((n) => n.id)),
    markPopped: state.markPopped,
  };
}
