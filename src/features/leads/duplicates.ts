import { findByKeys, phoneKeys } from '../../server/domain/phoneKey';
import { ApiError } from '../../shared/api/errors';
import type { TLeadDto } from '../../shared/api/types';

/** Лид с тем же номером. Сравнение в списке, который уже загружен: сервер всё равно проверит ещё раз. */
export function findDuplicate(
  leads: readonly TLeadDto[] | undefined,
  phone: string,
  excludeId?: string,
): TLeadDto | undefined {
  return findByKeys(leads ?? [], phoneKeys(phone), excludeId);
}

/** Краткие данные найденного лида из ответа сервера 409 `duplicate`. */
export interface IDuplicateRef {
  id: string;
  name: string;
}

/** Если ошибка «такой номер уже есть», возвращает лида, иначе null. */
export function duplicateOf(err: unknown): IDuplicateRef | null {
  if (!(err instanceof ApiError) || err.code !== 'duplicate') return null;
  const lead = (err.details as { lead?: Partial<IDuplicateRef> } | undefined)?.lead;
  return lead?.id ? { id: lead.id, name: lead.name ?? '' } : { id: '', name: '' };
}
