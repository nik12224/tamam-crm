import { useSyncExternalStore } from 'react';
import { dismissToast, getToasts, subscribeToasts } from './toast';
import { MOBILE_MAX_WIDTH } from '../config/ui';
import { useMediaQuery } from '../lib/useMediaQuery';
import SwipeAway from './SwipeAway';
import s from './ToastHost.module.scss';

export default function ToastHost() {
  const top = useMediaQuery(`(max-width: ${MOBILE_MAX_WIDTH}px)`);
  const list = useSyncExternalStore(subscribeToasts, getToasts);
  return (
    <div className={s.ToastHost__host} role="status" aria-live="polite">
      {list.map((t) => (
        <SwipeAway key={t.id} away={top ? 'up' : 'down'} onAway={() => dismissToast(t.id)}>
          <div className={s.ToastHost__toast}>
            <span>{t.text}</span>
            {t.action && (
              <button
                type="button"
                onClick={() => {
                  dismissToast(t.id);
                  t.action?.run();
                }}
              >
                {t.action.label}
              </button>
            )}
          </div>
        </SwipeAway>
      ))}
    </div>
  );
}
