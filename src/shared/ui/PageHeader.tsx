import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { useSearchParams } from 'react-router';
import NotificationBell from '../../features/notifications/ui/NotificationBell';
import Icon from './Icon';
import { useGlass } from './glass';
import s from './PageHeader.module.scss';
import { useMediaQuery } from '../lib/useMediaQuery';
import {
  HEADER_EXPAND_PX,
  HEADER_ROOM_PX,
  PANEL_GLASS_MIN_WIDTH,
  SCROLL_SHADOW_PX,
} from '../config/ui';

/**
 * Шапка экрана: плашка из стекла, при прокрутке заголовок уменьшается. Поиск живёт в адресе (?q=).
 * На телефоне стекло рисует сам браузер (размытие в стилях): движок Liquid Glass перерисовывается
 * скриптом на каждый сдвиг страницы, и в Safari на iPhone картинка под шапкой отставала от пальца.
 * Там же шапка всегда в одну строку: заголовок, лупа, кнопки экрана и колокольчик. Поле поиска
 * открывается по лупе на месте заголовка, чтобы шапка не съедала экран.
 */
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
  const wide = useMediaQuery(`(min-width: ${PANEL_GLASS_MIN_WIDTH}px)`);
  const node = useRef<HTMLElement>(null);
  const ref = useGlass<HTMLElement>({ type: 'rounded', radius: 26, blur: 2 }, wide, node);
  const [scrolled, setScrolled] = useState(false);
  const full = useRef(0);
  const [params, setParams] = useSearchParams();
  const input = useRef<HTMLInputElement>(null);
  const [finding, setFinding] = useState(false);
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
  // Сжатая шапка ниже полной. Освободившееся место держим отступом снизу (--ph-keep): страница
  // под шапкой не прыгает под пальцем (Safari сам прокрутку не поправляет) и не становится короче.
  useLayoutEffect(() => {
    const el = node.current;
    if (!el) return;
    const fit = () => {
      const h = el.offsetHeight;
      if (!scrolled) full.current = h;
      const keep = scrolled ? Math.max(0, full.current - h) : 0;
      el.style.setProperty('--ph-keep', `${keep}px`);
    };
    fit();
    // заголовок уменьшается плавно: отступ идёт за высотой шапки кадр в кадр
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, [scrolled]);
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
  // телефон: поле поиска открыто, пока в нём есть текст или его только что открыли лупой
  const field = wide || finding || !!q;
  return (
    <header
      ref={ref}
      className={`${s.PageHeader__top} ${scrolled ? s.PageHeader__scrolled : ''}`}
      data-finding={(!wide && search && field) || undefined}
      data-glass-hide
    >
      <div className={s.PageHeader__title}>
        <h1>{title}</h1>
        {sub && <div className={s.PageHeader__sub}>{sub}</div>}
      </div>
      <div className={s.PageHeader__spacer} />
      {search && field && (
        <label className={s.PageHeader__search}>
          <Icon name="search" size={16} />
          <input
            ref={input}
            type="search"
            enterKeyHint="search"
            placeholder={searchLabel}
            aria-label={searchLabel}
            maxLength={100}
            autoFocus={!wide && finding}
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
          <kbd>⌘K</kbd>
          {!wide && (
            <button
              type="button"
              className={s.PageHeader__close}
              aria-label="Закрыть поиск"
              onClick={() => {
                setQ('');
                setFinding(false);
              }}
            >
              <Icon name="close" size={18} />
            </button>
          )}
        </label>
      )}
      {search && !field && (
        <button
          type="button"
          className={s.PageHeader__find}
          aria-label={searchLabel}
          onClick={() => setFinding(true)}
        >
          <Icon name="search" size={20} />
        </button>
      )}
      <div className={s.PageHeader__actions}>
        {children}
        <NotificationBell />
      </div>
    </header>
  );
}
