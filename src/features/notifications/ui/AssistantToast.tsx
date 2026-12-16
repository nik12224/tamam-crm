import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import Icon from '../../../shared/ui/Icon';
import { useOpenLead } from '../../leads/useOpenLead';
import type { INotice } from '../engine';
import { useNotices } from '../useNotices';
import s from './Notifications.module.scss';

const TYPING_MS = 1300;
const SHOW_MS = 9000;
const LEAVE_MS = 240;

const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * Всплывающее уведомление помощника: выезжает, чуть покачивается, «печатает…» и показывает текст.
 * Каждое уведомление всплывает один раз. Остаётся в колокольчике, пока не прочитано.
 */
export default function AssistantToast() {
  const n = useNotices();
  const nav = useNavigate();
  const { open } = useOpenLead();
  const [cur, setCur] = useState<INotice | null>(null);
  const [typing, setTyping] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const timers = useRef<number[]>([]);

  const next = n.unread.find((x) => !n.popped.has(x.id));

  const clear = () => {
    timers.current.forEach(clearTimeout);
    timers.current = [];
  };

  const close = () => {
    clear();
    setLeaving(true);
    timers.current.push(
      window.setTimeout(
        () => {
          setCur(null);
          setLeaving(false);
        },
        reduced() ? 0 : LEAVE_MS,
      ),
    );
  };

  // берём следующее непоказанное уведомление, пока вкладка на виду
  useEffect(() => {
    if (cur || !next || document.visibilityState !== 'visible') return;
    n.markPopped(next.id);
    setCur(next);
    setLeaving(false);
    const typingOn = !reduced();
    setTyping(typingOn);
    timers.current.push(
      window.setTimeout(() => setTyping(false), typingOn ? TYPING_MS : 0),
      window.setTimeout(close, (typingOn ? TYPING_MS : 0) + SHOW_MS),
    );
    // close и n меняются каждый рендер, а нужна только смена «следующего»
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cur, next?.id]);

  useEffect(() => clear, []);

  if (!cur) return null;
  const go = () => {
    n.markRead([cur.id]);
    close();
    if (cur.leadId) open(cur.leadId);
    else nav(cur.kind === 'demo' ? '/sites' : '/');
  };
  return (
    <div
      className={s.Notifications__toast}
      data-leaving={leaving}
      role="status"
      aria-live="polite"
      onClick={go}
    >
      <span className={s.Notifications__avatar}>
        <Icon name="ai" size={20} />
      </span>
      <span className={s.Notifications__toastBody}>
        <b>{n.assistant}</b>
        {typing ? (
          <span className={s.Notifications__typing} aria-label={`${n.assistant} печатает`}>
            <i />
            <i />
            <i />
          </span>
        ) : (
          <span className={`${s.Notifications__text} ${s.Notifications__reveal}`}>{cur.text}</span>
        )}
      </span>
      <button
        type="button"
        className={s.Notifications__close}
        aria-label="Закрыть"
        onClick={(e) => {
          e.stopPropagation();
          close();
        }}
      >
        <Icon name="close" size={14} />
      </button>
    </div>
  );
}
