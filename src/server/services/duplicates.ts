/**
 * Дубликаты лидов по номеру телефона. Сравнение только внутри лидов одного человека:
 * репозиторий уже отдаёт только его записи.
 */
import type { TLeadRecord } from '../domain/lead';
import { storedStage } from '../domain/funnel';
import { findByKeys, leadPhoneKeys } from '../domain/phoneKey';
import { HttpError } from '../lib/http';
import { HTTP_STATUS } from '../config/http';
import type { ILeadRepository } from '../repositories/types';

export const DUPLICATE_CODE = 'duplicate';

/** Что показываем в предупреждении: коротко о найденном лиде. */
export interface IDuplicateInfo {
  id: string;
  name: string;
  phone: string;
  /** Ключ стадии, см. storedStage. */
  stage: string;
}

/**
 * Бросает 409 `duplicate`, если у кого-то из других лидов уже есть такой номер.
 * При правке проверяются только новые номера: старый дубликат не мешает менять остальное.
 * allow: человек уже увидел предупреждение и выбрал «всё равно».
 */
export async function assertNoDuplicate(
  leads: ILeadRepository,
  next: Pick<TLeadRecord, 'phone' | 'extra'>,
  opts: { allow?: boolean; current?: TLeadRecord } = {},
): Promise<void> {
  if (opts.allow) return;
  const before = new Set(opts.current ? leadPhoneKeys(opts.current) : []);
  const fresh = leadPhoneKeys(next).filter((k) => !before.has(k));
  if (!fresh.length) return;
  const found = findByKeys(await leads.list(), fresh, opts.current?.id);
  if (!found) return;
  const lead: IDuplicateInfo = {
    id: found.id,
    name: found.name,
    phone: found.phone,
    stage: storedStage(found),
  };
  throw new HttpError(HTTP_STATUS.CONFLICT, DUPLICATE_CODE, {
    lead,
    message: `Такой номер уже есть у лида «${found.name}» (id ${found.id}). Если это действительно другой лид, повторите запрос с allowDuplicate: true.`,
  });
}
