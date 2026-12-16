import * as Popover from '@radix-ui/react-popover';
import { useSyncExternalStore } from 'react';
import { useNavigate } from 'react-router';
import Icon from '../../../shared/ui/Icon';
import { timeLabel, type INotice } from '../engine';
import { useOpenLead } from '../../leads/useOpenLead';
import { getPanelOpen, setPanelOpen, subscribePanel } from '../panelStore';
import { useNotices } from '../useNotices';
import s from './Notifications.module.scss';

/** Колокольчик со счётчиком непрочитанного и списком уведомлений помощника. */
export default function NotificationBell() {
  const n = useNotices();
  const nav = useNavigate();
  const { open } = useOpenLead();
  const isOpen = useSyncExternalStore(subscribePanel, getPanelOpen);
  const setOpen = setPanelOpen;

  const go = (x: INotice) => {
    n.markRead([x.id]);
    setOpen(false);
    if (x.leadId) open(x.leadId);
    else nav(x.kind === 'demo' ? '/sites' : '/');
  };

  return (
    <Popover.Root open={isOpen} onOpenChange={setOpen}>
      <Popover.Trigger asChild>
        <button
          type="button"
          className={s.Notifications__bell}
          data-ring={n.unread.length > 0}
          aria-label={
            n.unread.length > 0 ? `Уведомления, непрочитанных: ${n.unread.length}` : 'Уведомления'
          }
        >
          <Icon name="bell" size={20} />
          {n.unread.length > 0 && <span className={s.Notifications__badge}>{n.unread.length}</span>}
        </button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          className={s.Notifications__panel}
          align="end"
          sideOffset={8}
          collisionPadding={12}
        >
          <div className={s.Notifications__head}>
            <h2>Уведомления</h2>
            {n.unread.length > 0 && (
              <button type="button" onClick={n.markAllRead}>
                Прочитать всё
              </button>
            )}
          </div>
          {n.notices.length === 0 ? (
            <p className={s.Notifications__empty}>
              Пока тихо. Сводка придёт утром, напоминания о шагах за 10 минут до срока.
            </p>
          ) : (
            n.notices.map((x) => (
              <button
                key={x.id}
                type="button"
                className={s.Notifications__item}
                data-unread={!n.read.has(x.id)}
                onClick={() => go(x)}
              >
                <span className={s.Notifications__avatar}>
                  <Icon name="ai" size={18} />
                </span>
                <span className={s.Notifications__itemBody}>
                  <small className={s.Notifications__meta}>
                    {n.assistant}, {timeLabel(x.at)}
                  </small>
                  {x.title && (
                    <span className={s.Notifications__title} title={x.title}>
                      {x.title}
                    </span>
                  )}
                  <span className={s.Notifications__text}>{x.text}</span>
                </span>
              </button>
            ))
          )}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
