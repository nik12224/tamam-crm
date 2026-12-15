import { MAX_TOASTS, TOAST_MS, TOAST_WITH_ACTION_MS } from '../config/ui';
type TSubscriber = () => void;

export interface IToastItem {
  id: number;
  text: string;
  action?: { label: string; run: () => void };
}

let items: IToastItem[] = [];
let seq = 0;
const subs = new Set<TSubscriber>();
const emit = () => subs.forEach((f) => f());

export function dismissToast(id: number) {
  items = items.filter((x) => x.id !== id);
  emit();
}

export function subscribeToasts(f: TSubscriber) {
  subs.add(f);
  return () => {
    subs.delete(f);
  };
}

export const getToasts = () => items;

/** Короткое уведомление внизу экрана. Ошибка записи может нести кнопку «Повторить». */
export const toast = {
  show(text: string, action?: IToastItem['action']) {
    const id = ++seq;
    items = [...items.slice(-(MAX_TOASTS - 1)), { id, text, ...(action ? { action } : {}) }];
    emit();
    setTimeout(() => dismissToast(id), action ? TOAST_WITH_ACTION_MS : TOAST_MS);
  },
};
