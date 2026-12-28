import { useEffect, useMemo, useState } from 'react';
import { MS_PER_MINUTE } from '../../shared/config/time';
import { todayIso } from '../../shared/lib/date';
import { useDemoOpens } from '../demo/queries';
import { useProjects } from '../projects/queries';
import { useExtras } from '../projects/extrasQueries';
import { useDueTasks } from '../projects/ui/TodayTasks';
import { useDueRenewals } from '../projects/useRenewals';
import { useSites } from '../sites/queries';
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
  const demo = useDemoOpens();
  const { data: sites } = useSites();
  const { isPending: projectsPending } = useProjects();
  const { isPending: extrasPending } = useExtras();
  const tasks = useDueTasks();
  const renewals = useDueRenewals();
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), TICK_MS);
    return () => clearInterval(t);
  }, []);
  const ready = settingsReady && state.ready && demo.ready && !projectsPending && !extrasPending;
  const notices = useMemo(() => {
    if (!ready) return [];
    const names = new Map((data ?? []).map((l) => [l.id, l.name]));
    const titles = new Map((sites ?? []).map((x) => [x.id, x.title]));
    const events = demo.opens.map((o) => ({
      id: o.id,
      at: o.at,
      leadId: o.leadId && names.has(o.leadId) ? o.leadId : null,
      who: (o.leadId && names.get(o.leadId)) || titles.get(o.siteId) || 'Кто-то',
    }));
    // продление попадает в сводку с первого дня напоминания, а не только в сам день срока
    const today = todayIso(now);
    const dues = [
      ...tasks.map((r) => r.task.due),
      ...renewals.map(({ renewal }) => (renewal.due < today ? renewal.due : today)),
    ];
    return buildNotices(data ?? [], now, settings, events, dues);
  }, [data, sites, now, settings, ready, demo.opens, tasks, renewals]);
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
