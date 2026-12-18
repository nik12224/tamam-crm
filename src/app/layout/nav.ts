import type { TIconName } from '../../shared/ui/Icon';

export interface INavItem {
  to: string;
  label: string;
  icon: TIconName;
  /** Какой счётчик показывать рядом. */
  badge?: 'todo' | 'active';
}

/** Разделы CRM. «Проекты» появятся на Этапе 6. */
export const NAV: INavItem[] = [
  { to: '/', label: 'Сегодня', icon: 'today', badge: 'todo' },
  { to: '/board', label: 'Воронка', icon: 'board', badge: 'active' },
  { to: '/leads', label: 'Все лиды', icon: 'list' },
  { to: '/sites', label: 'Сайты и демо', icon: 'sites' },
];

/** Служебные разделы: в меню слева внизу и на экране «Ещё» на телефоне. */
export const EXTRA_NAV: INavItem[] = [
  { to: '/data', label: 'Данные', icon: 'download' },
  { to: '/ai', label: 'Нейросети', icon: 'ai' },
  { to: '/settings', label: 'Настройки', icon: 'sliders' },
];

/** Нижняя панель телефона: 4 раздела и «+» посередине. «Жду ответа» живёт фильтром в «Все лиды». */
export const TABS: INavItem[] = [
  NAV[0]!,
  { ...NAV[1]!, badge: undefined },
  { ...NAV[2]!, label: 'Лиды' },
  { to: '/more', label: 'Ещё', icon: 'more' },
];
