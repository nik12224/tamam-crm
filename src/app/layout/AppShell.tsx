import { useEffect, useState, type ReactNode } from 'react';
import { NavLink, useLocation } from 'react-router';
import { leadCounters } from '../../features/leads/today';
import { useMe } from '../../features/auth/queries';
import { useLeads } from '../../features/leads/queries';
import { useLiveSync } from '../../features/live/useLiveSync';
import { useNewLead } from '../../features/leads/useNewLead';
import { useDueTasks } from '../../features/projects/ui/TodayTasks';
import { useDueRenewals } from '../../features/projects/useRenewals';
import { useSettings } from '../../features/settings/queries';
import { useTimeZoneSync } from '../../features/settings/useTimeZoneSync';
import AssistantToast from '../../features/notifications/ui/AssistantToast';
import OnboardingGate from '../../features/onboarding/OnboardingGate';
import { useWizardOpen } from '../../features/onboarding/store';
import TelegramBack from '../../features/telegram/TelegramBack';
import Tour from '../../features/tour/Tour';
import UpdateBanner from '../../features/version/ui/UpdateBanner';
import WhatsNewGate from '../../features/version/ui/WhatsNewGate';
import { APP_VERSION } from '../../features/version/info';
import { setWhatsNew } from '../../features/version/store';
import { useTourRunning } from '../../features/tour/store';
import SoundPrompt from '../../features/notifications/ui/SoundPrompt';
import { useTheme, type TThemeMode } from '../../features/theme/useTheme';
import Icon from '../../shared/ui/Icon';
import ToastHost from '../../shared/ui/ToastHost';
import { requestGlassSnapshot } from '../../shared/ui/glass';
import s from './AppShell.module.scss';
import { EXTRA_NAV, NAV, TABS, type INavItem } from './nav';

const THEMES: [TThemeMode, string, 'auto' | 'sun' | 'moon'][] = [
  ['auto', 'Как в системе', 'auto'],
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

export default function AppShell({ children }: { children: ReactNode }) {
  const { narrow, toggle } = useNarrowMenu();
  useLiveSync();
  useTimeZoneSync();
  const me = useMe();
  const { mode, setMode } = useTheme();
  const { data: leads = [] } = useLeads();
  const counts = leadCounters(leads);
  const dueCount = useDueTasks().length + useDueRenewals().length;
  const { pathname } = useLocation();
  const { openNew } = useNewLead();
  const settings = useSettings();
  const brand = settings.brandName;
  // пока идёт мастер или экскурсия, помощник молчит: плашка закрывала бы подсказки
  const wizardOpen = useWizardOpen();
  const tourRunning = useTourRunning();
  const quiet = wizardOpen || tourRunning;

  // название вкладки браузера: своё у каждого
  useEffect(() => {
    document.title = brand;
  }, [brand]);

  // новый экран или новые данные: стекло обновляет снимок того, что под ним
  useEffect(() => {
    requestGlassSnapshot();
  }, [pathname, leads, narrow]);

  const badge = (k?: INavItem['badge']) => (k === 'tasks' ? dueCount : k ? counts[k] : 0);

  return (
    <div className={`${s.AppShell__app} ${narrow ? s.AppShell__narrow : ''}`}>
      <aside className={s.AppShell__side} data-glass-hide aria-label="Разделы">
        <div className={s.AppShell__logo}>
          <i>
            {settings.brandLogo ? (
              <img src={settings.brandLogo} alt="" width={32} height={32} />
            ) : (
              brand.slice(0, 1).toUpperCase()
            )}
          </i>
          <span className={s.AppShell__label}>{brand}</span>
        </div>
        <button
          type="button"
          className={s.AppShell__create}
          onClick={openNew}
          title="Новый лид"
          data-tour="new"
        >
          <Icon name="plus" size={18} />
          <span className={s.AppShell__label}>Новый лид</span>
        </button>
        <nav>
          {NAV.map((n) => (
            <NavLink
              key={n.to}
              to={n.to}
              end
              title={n.label}
              className={({ isActive }) => `${s.AppShell__nav} ${isActive ? s.AppShell__on : ''}`}
            >
              <Icon name={n.icon} />
              <span className={s.AppShell__label}>{n.label}</span>
              {badge(n.badge) > 0 && (
                <b className={n.badge !== 'active' ? s.AppShell__red : undefined}>
                  {badge(n.badge)}
                </b>
              )}
            </NavLink>
          ))}
        </nav>
        <div className={s.AppShell__foot}>
          {EXTRA_NAV.map((n) => (
            <NavLink
              key={n.to}
              to={n.to}
              title={n.label}
              data-tour={n.to === '/ai' ? 'ai' : undefined}
              className={({ isActive }) => `${s.AppShell__nav} ${isActive ? s.AppShell__on : ''}`}
            >
              <Icon name={n.icon} />
              <span className={s.AppShell__label}>{n.label}</span>
            </NavLink>
          ))}
          <div className={s.AppShell__panel}>
            <div className={s.AppShell__theme} role="group" aria-label="Тема">
              {THEMES.map(([m, label, icon]) => (
                <button
                  key={m}
                  type="button"
                  aria-pressed={mode === m}
                  aria-label={`Тема: ${label}`}
                  title={`Тема: ${label}`}
                  onClick={() => setMode(m)}
                >
                  <Icon name={icon} size={16} />
                </button>
              ))}
            </div>
            <button
              type="button"
              className={s.AppShell__collapse}
              onClick={toggle}
              aria-label={narrow ? 'Развернуть меню' : 'Свернуть меню'}
              title={narrow ? 'Развернуть меню' : 'Свернуть меню'}
            >
              <Icon name={narrow ? 'panelOpen' : 'panelClose'} size={18} />
              <span className={s.AppShell__label}>Свернуть меню</span>
            </button>
            <button
              type="button"
              className={s.AppShell__version}
              title="Что нового"
              onClick={() => setWhatsNew(true, true)}
            >
              {narrow ? 'v' : 'Версия '}
              {APP_VERSION}
            </button>
          </div>
          <NavLink
            to="/profile"
            title="Профиль"
            className={({ isActive }) => `${s.AppShell__me} ${isActive ? s.AppShell__on : ''}`}
          >
            <i>
              <Icon name="user" size={15} />
            </i>
            <span className={s.AppShell__label}>{me.data?.login ?? 'Профиль'}</span>
          </NavLink>
        </div>
      </aside>

      <TelegramBack />
      <ToastHost />
      {!quiet && <AssistantToast />}
      <SoundPrompt />
      <OnboardingGate />
      <Tour />
      <WhatsNewGate />
      <UpdateBanner />
      <main className={s.AppShell__main} data-glass-content>
        {children}
      </main>

      <nav className={s.AppShell__tabbar} data-glass-skip aria-label="Разделы">
        {TABS.slice(0, 2).map((t) => (
          <TabLink key={t.to} item={t} count={badge(t.badge)} />
        ))}
        <button
          type="button"
          className={s.AppShell__add}
          aria-label="Новый лид"
          title="Новый лид"
          data-tour="new"
          onClick={openNew}
        >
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
    <NavLink
      to={item.to}
      end
      data-tour={item.to === '/more' ? 'ai' : undefined}
      className={({ isActive }) => `${s.AppShell__tab} ${isActive ? s.AppShell__on : ''}`}
    >
      <Icon name={item.icon} size={22} />
      {item.label}
      {count > 0 && <em>{count}</em>}
    </NavLink>
  );
}
