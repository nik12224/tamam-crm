import { useSyncExternalStore } from 'react';
import { dismissToast, getToasts, subscribeToasts } from './toast';
import s from './ToastHost.module.scss';

export default function ToastHost() {
  const list = useSyncExternalStore(subscribeToasts, getToasts);
  return (
    <div className={s.ToastHost__host} role="status" aria-live="polite">
      {list.map((t) => (
        <div key={t.id} className={s.ToastHost__toast}>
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
      ))}
    </div>
  );
}
