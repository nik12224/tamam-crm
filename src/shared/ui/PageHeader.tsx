import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useSearchParams } from 'react-router';
import NotificationBell from '../../features/notifications/ui/NotificationBell';
import Icon from './Icon';
import { useGlass } from './glass';
import s from './PageHeader.module.scss';
import { HEADER_EXPAND_PX, HEADER_ROOM_PX, SCROLL_SHADOW_PX } from '../config/ui';

/** Шапка экрана: плашка из стекла, при прокрутке заголовок уменьшается. Поиск живёт в адресе (?q=). */
export default function PageHeader({
  title,
  sub,
  searchLabel = 'Найти лида',
  search = true,
  children,
}: {
  title: string;
  sub?: string;
  /** Подпись и подсказка поля поиска. */
  searchLabel?: string;
  /** Показывать ли поле поиска (на экранах без списка оно не нужно). */
  search?: boolean;
  children?: ReactNode;
}) {
  const ref = useGlass<HTMLElement>({ type: 'rounded', radius: 26, blur: 2 });
  const [scrolled, setScrolled] = useState(false);
  const [params, setParams] = useSearchParams();
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    // Сжатие шапки укорачивает страницу. Без запаса прокрутки и без гистерезиса шапка мигала бы
    // на коротких страницах: сжалась, страница стала короче, прокрутка сбросилась, шапка выросла.
    const on = () =>
      setScrolled((was) => {
        if (was) return scrollY > HEADER_EXPAND_PX;
        const room = document.documentElement.scrollHeight - innerHeight;
        return scrollY > SCROLL_SHADOW_PX && room > HEADER_ROOM_PX;
      });
    on();
    addEventListener('scroll', on, { passive: true });
    return () => removeEventListener('scroll', on);
  }, []);
  // ⌘K или Ctrl+K ставит курсор в поиск
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        input.current?.focus();
      }
    };
    addEventListener('keydown', on);
    return () => removeEventListener('keydown', on);
  }, []);
  const q = params.get('q') ?? '';
  const setQ = (v: string) =>
    setParams(
      (p) => {
        const n = new URLSearchParams(p);
        if (v) n.set('q', v);
        else n.delete('q');
        return n;
      },
      { replace: true },
    );
  return (
    <header
      ref={ref}
      className={`${s.PageHeader__top} ${scrolled ? s.PageHeader__scrolled : ''}`}
      data-glass-hide
    >
      <div className={s.PageHeader__title}>
        <h1>{title}</h1>
        {sub && <div className={s.PageHeader__sub}>{sub}</div>}
      </div>
      <div className={s.PageHeader__spacer} />
      {search && (
        <label className={s.PageHeader__search}>
          <Icon name="search" size={16} />
          <input
            ref={input}
            type="search"
            placeholder={searchLabel}
            aria-label={searchLabel}
            maxLength={100}
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
          <kbd>⌘K</kbd>
        </label>
      )}
      <div className={s.PageHeader__actions}>
        {children}
        <NotificationBell />
      </div>
    </header>
  );
}
