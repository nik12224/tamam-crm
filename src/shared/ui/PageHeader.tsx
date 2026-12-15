import { useEffect, useState, type ReactNode } from 'react';
import { Icon } from './Icon';
import { useGlass } from './glass';
import s from './PageHeader.module.css';

/** Шапка экрана: плашка из стекла, при прокрутке заголовок уменьшается, как в iOS. */
export function PageHeader({ title, sub, children }: { title: string; sub?: string; children?: ReactNode }) {
  const ref = useGlass<HTMLDivElement>({ type: 'rounded', radius: 26, blur: 2 });
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const on = () => setScrolled(scrollY > 24);
    on();
    addEventListener('scroll', on, { passive: true });
    return () => removeEventListener('scroll', on);
  }, []);
  return (
    <header ref={ref} className={`${s.top} ${scrolled ? s.scrolled : ''}`} data-glass-hide>
      <div className={s.title}>
        <h1>{title}</h1>
        {sub && <div className={s.sub}>{sub}</div>}
      </div>
      <div className={s.spacer} />
      <label className={s.search}>
        <Icon name="search" size={16} />
        <input type="search" placeholder="Найти лида" aria-label="Найти лида" disabled title="Поиск появится на Этапе 3" />
        <kbd>⌘K</kbd>
      </label>
      {children && <div className={s.actions}>{children}</div>}
    </header>
  );
}
