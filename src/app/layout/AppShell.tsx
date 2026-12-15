import { useEffect, useState, type ReactNode } from 'react';
import { NavLink, useLocation } from 'react-router';
import { leadCounters } from '../../features/leads/today';
import { useLeads } from '../../features/leads/queries';
import { useTheme, type ThemeMode } from '../../features/theme/useTheme';
import { Icon } from '../../shared/ui/Icon';
import { requestGlassSnapshot, useGlass } from '../../shared/ui/glass';
import s from './AppShell.module.css';
import { NAV, TABS } from './nav';

const THEMES: [ThemeMode, string, 'auto' | 'sun' | 'moon'][] = [
  ['auto', 'Авто', 'auto'],
  ['light', 'Светлая', 'sun'],
  ['dark', 'Тёмная', 'moon'],
];
const NARROW_KEY = 'tamam-crm-menu';

/** Меню сворачивается само на узком ноутбуке, если человек не выбрал иначе. */
function useNarrowMenu() {
  const [pref, setPref] = useState(() => localStorage.getItem(NARROW_KEY));
  const [small, setSmall] = useState(() => matchMedia('(max-width: 1279px)').matches);
  useEffect(() => {
    const mq = matchMedia('(max-width: 1279px)');
    const on = () => setSmall(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);
  const narrow = pref ? pref === 'narrow' : small;
  const toggle = () => {
    const next = narrow ? 'wide' : 'narrow';
    localStorage.setItem(NARROW_KEY, next);
    setPref(next);
  };
  return { narrow, toggle };
}

export function AppShell({ children }: { children: ReactNode }) {
  const { narrow, toggle } = useNarrowMenu();
  const { mode, setMode } = useTheme();
  const { data: leads = [] } = useLeads();
  const counts = leadCounters(leads);
  const tabRef = useGlass<HTMLElement>({ type: 'pill', blur: 2 });
  const { pathname } = useLocation();

  // новый экран или новые данные: стекло обновляет снимок того, что под ним
  useEffect(() => {
    requestGlassSnapshot();
  }, [pathname, leads, narrow]);

  const badge = (k?: 'todo' | 'active' | 'waiting') => (k ? counts[k] : 0);

  return (
    <div className={`${s.app} ${narrow ? s.narrow : ''}`}>
      <aside className={s.side} data-glass-hide aria-label="Разделы">
        <div className={s.logo}>
          <i>T</i>
          <span className={s.label}>Tamam CRM</span>
        </div>
        <nav>
          {NAV.map((n) => (
            <NavLink key={n.to} to={n.to} end title={n.label} className={({ isActive }) => `${s.nav} ${isActive ? s.on : ''}`}>
              <Icon name={n.icon} />
              <span className={s.label}>{n.label}</span>
              {badge(n.badge) > 0 && <b className={n.badge === 'todo' ? s.red : undefined}>{badge(n.badge)}</b>}
            </NavLink>
          ))}
        </nav>
        <div className={s.foot}>
          <div className={s.theme} role="group" aria-label="Тема">
            {THEMES.map(([m, label, icon]) => (
              <button key={m} type="button" aria-pressed={mode === m} title={`Тема: ${label}`} onClick={() => setMode(m)}>
                <Icon name={icon} size={14} />
                <span className={s.label}>{label}</span>
              </button>
            ))}
          </div>
          <button type="button" className={`${s.nav} ${s.collapse}`} onClick={toggle} title={narrow ? 'Развернуть меню' : 'Свернуть меню'}>
            <Icon name={narrow ? 'chev' : 'back'} size={16} />
            <span className={s.label}>Свернуть меню</span>
          </button>
          <div className={s.me}>
            <i>
              <Icon name="user" size={15} />
            </i>
            <span className={s.label}>Заур</span>
          </div>
        </div>
      </aside>

      <main className={s.main} data-glass-content>
        {children}
      </main>

      <nav ref={tabRef} className={s.tabbar} data-glass-skip aria-label="Разделы">
        {TABS.slice(0, 2).map((t) => (
          <TabLink key={t.to} item={t} count={badge(t.badge)} />
        ))}
        <button type="button" className={s.add} aria-label="Новый лид" title="Новый лид (Этап 3)" disabled>
          <Icon name="plus" size={24} />
        </button>
        {TABS.slice(2).map((t) => (
          <TabLink key={t.to} item={t} count={badge(t.badge)} />
        ))}
      </nav>
    </div>
  );
}

function TabLink({ item, count }: { item: (typeof TABS)[number]; count: number }) {
  return (
    <NavLink to={item.to} end className={({ isActive }) => `${s.tab} ${isActive ? s.on : ''}`}>
      <Icon name={item.icon} size={22} />
      {item.label}
      {count > 0 && <em>{count}</em>}
    </NavLink>
  );
}
