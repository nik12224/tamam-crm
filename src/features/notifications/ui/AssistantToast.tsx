import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import Icon from '../../../shared/ui/Icon';
import { useOpenLead } from '../../leads/useOpenLead';
import type { INotice } from '../engine';
import { setPanelOpen } from '../panelStore';
import { useNotices } from '../useNotices';
import { useSettings } from '../../settings/queries';
import { playNotifySound, unlockSoundOnFirstTouch } from '../sound';
import SwipeAway from '../../../shared/ui/SwipeAway';
import s from './Notifications.module.scss';

/** Сколько всплывающих окон может висеть одновременно. Остальные тихо ждут в колокольчике. */
export const MAX_VISIBLE_TOASTS = 2;
const TYPING_MS = 1300;
const SHOW_MS = 9000;
const LEAVE_MS = 240;
/** Зазор между окном и шапкой, px. */
const GAP_PX = 8;
const TOP_FALLBACK_PX = 16;
const RECHECK_MS = 300;

const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

interface IShown {
  notice: INotice;
  typing: boolean;
  leaving: boolean;
}

/** Нижняя граница шапки экрана: окна ставим под неё, чтобы не закрывать поиск и колокольчик. */
function useHeaderBottom(active: boolean): number {
  const get = () => {
    const h = document.querySelector('header');
    return h ? Math.round(h.getBoundingClientRect().bottom) + GAP_PX : TOP_FALLBACK_PX;
  };
  const [top, setTop] = useState(get);
  useEffect(() => {
    if (!active) return;
    // Шапка может появиться позже окна (страница ещё грузится), поэтому проверяем и по таймеру
    const update = () => setTop(get());
    update();
    const timer = setInterval(update, RECHECK_MS);
    addEventListener('scroll', update, { passive: true });
    addEventListener('resize', update);
    return () => {
      clearInterval(timer);
      removeEventListener('scroll', update);
      removeEventListener('resize', update);
    };
  }, [active]);
  return top;
}

/**
 * Всплывающие окна помощника: выезжают, чуть покачиваются, «печатает…» и показывают текст.
 * Одновременно не больше двух. Если новых больше, лишние тихо ложатся в колокольчик.
 * Каждое уведомление всплывает один раз. «Показать все» открывает список.
 */
export default function AssistantToast() {
  const n = useNotices();
  const nav = useNavigate();
  const { open } = useOpenLead();
  const [shown, setShown] = useState<IShown[]>([]);
  const timers = useRef(new Map<string, number[]>());
  const top = useHeaderBottom(shown.length > 0);
  const { sound, soundKind } = useSettings();

  useEffect(() => unlockSoundOnFirstTouch(), []);

  const clearTimers = (id: string) => {
    timers.current.get(id)?.forEach(clearTimeout);
    timers.current.delete(id);
  };
  const patch = (id: string, change: Partial<IShown>) =>
    setShown((list) => list.map((x) => (x.notice.id === id ? { ...x, ...change } : x)));

  const close = (id: string) => {
    clearTimers(id);
    patch(id, { leaving: true });
    timers.current.set(id, [
      window.setTimeout(
        () => {
          setShown((list) => list.filter((x) => x.notice.id !== id));
          timers.current.delete(id);
        },
        reduced() ? 0 : LEAVE_MS,
      ),
    ]);
  };

  // Берём самые свежие непоказанные в свободные места, остальные помечаем показанными без окна.
  useEffect(() => {
    if (document.visibilityState !== 'visible') return;
    const fresh = n.unread.filter(
      (x) => !n.popped.has(x.id) && !shown.some((y) => y.notice.id === x.id),
    );
    if (fresh.length === 0) return;
    const take = fresh.slice(0, Math.max(MAX_VISIBLE_TOASTS - shown.length, 0));
    n.markPopped(fresh.map((x) => x.id));
    if (take.length === 0) return;
    if (sound) playNotifySound(soundKind);
    const typingOn = !reduced();
    setShown((list) => [
      ...take.map((notice) => ({ notice, typing: typingOn, leaving: false })),
      ...list,
    ]);
    for (const { id } of take) {
      timers.current.set(id, [
        window.setTimeout(() => patch(id, { typing: false }), typingOn ? TYPING_MS : 0),
        window.setTimeout(() => close(id), (typingOn ? TYPING_MS : 0) + SHOW_MS),
      ]);
    }
    // close и patch меняются каждый рендер, а нужна только смена списка уведомлений
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [n.unread, n.popped, shown.length]);

  useEffect(() => {
    const t = timers.current;
    return () => {
      t.forEach((list) => list.forEach(clearTimeout));
      t.clear();
    };
  }, []);

  if (shown.length === 0) return null;

  const go = (x: INotice) => {
    n.markRead([x.id]);
    close(x.id);
    if (x.leadId) open(x.leadId);
    else nav(x.kind === 'demo' ? '/sites' : '/');
  };
  const showAll = () => {
    shown.forEach((x) => close(x.notice.id));
    setPanelOpen(true);
  };

  return (
    <div className={s.Notifications__stack} style={{ top }}>
      {shown.map(({ notice, typing, leaving }) => (
        <SwipeAway key={notice.id} away="up" onAway={() => close(notice.id)}>
          <div
            className={s.Notifications__toast}
            data-leaving={leaving}
            role="status"
            aria-live="polite"
          >
            {/* Нажимаемая часть: настоящая кнопка, чтобы открыть лида можно было и с клавиатуры */}
            <button type="button" className={s.Notifications__toastMain} onClick={() => go(notice)}>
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
                  <span className={s.Notifications__reveal}>
                    {notice.title && (
                      <span className={s.Notifications__title} title={notice.title}>
                        {notice.title}
                      </span>
                    )}
                    <span className={s.Notifications__text}>{notice.text}</span>
                  </span>
                )}
              </span>
            </button>
            <button
              type="button"
              className={s.Notifications__close}
              aria-label="Закрыть"
              onClick={() => close(notice.id)}
            >
              <Icon name="close" size={14} />
            </button>
          </div>
        </SwipeAway>
      ))}
      <button type="button" className={s.Notifications__showAll} onClick={showAll}>
        Показать все{n.unread.length > shown.length ? ` (${n.unread.length})` : ''}
      </button>
    </div>
  );
}
