import { TASK_SIDES } from './project';

/** Доступ проекта. Сам пароль сюда не попадает никогда, только признак, что он есть. */
export interface IAccess {
  id: string;
  projectId: string;
  title: string;
  url: string;
  login: string;
  hasPassword: boolean;
  created: number;
}

/** Как часто продлевать. */
export const RENEWAL_PERIODS = ['month', 'year'] as const;
export type TRenewalPeriod = (typeof RENEWAL_PERIODS)[number];
/** Кто платит: я или клиент. */
export const RENEWAL_PAYERS = TASK_SIDES;
export type TRenewalPayer = (typeof RENEWAL_PAYERS)[number];

export interface IRenewal {
  id: string;
  /** null: моя подписка, без проекта. */
  projectId: string | null;
  title: string;
  /** Оплачено до этого дня, ГГГГ-ММ-ДД. */
  due: string;
  /** Рубли, целое число. 0: сумма не указана. */
  amount: number;
  payer: TRenewalPayer;
  period: TRenewalPeriod;
  /** За сколько дней до срока показать в «Сегодня». */
  remindDays: number;
  created: number;
}

export interface IProjectFile {
  id: string;
  projectId: string;
  title: string;
  /** Ссылка (Google Диск и другие). Пусто: файл лежит в самой CRM. */
  url: string;
  mime: string;
  /** Байт. У ссылки 0. */
  size: number;
  created: number;
}

export interface IProjectExtras {
  accesses: IAccess[];
  renewals: IRenewal[];
  files: IProjectFile[];
  /** Ключ шифрования настроен: пароли можно сохранять. */
  vault: boolean;
}

const MONTHS_IN_YEAR = 12;
const p2 = (n: number): string => String(n).padStart(2, '0');

function addMonths(iso: string, count: number): string {
  const [y = 0, m = 1, d = 1] = iso.split('-').map(Number);
  const index = y * MONTHS_IN_YEAR + (m - 1) + count;
  const year = Math.floor(index / MONTHS_IN_YEAR);
  const month = (index % MONTHS_IN_YEAR) + 1;
  // 31 января плюс месяц: последний день февраля, а не 3 марта
  const last = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return `${year}-${p2(month)}-${p2(Math.min(d, last))}`;
}

/**
 * Срок после «Продлил»: плюс месяц или год от прежнего срока. Если продление давно пропущено,
 * шагаем дальше, пока срок не окажется в будущем.
 */
export function nextDue(due: string, period: TRenewalPeriod, today: string): string {
  const step = period === 'year' ? MONTHS_IN_YEAR : 1;
  let count = step;
  while (addMonths(due, count) <= today) count += step;
  return addMonths(due, count);
}
