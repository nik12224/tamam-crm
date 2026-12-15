import { api } from '../../shared/api/client';
import type { ITransferDoc } from './transfer';

export type TCollection = 'leads' | 'sites';

/** Все записи в формате старой CRM: так экспорт читается и старым интерфейсом. */
export const fetchCollection = (col: TCollection, signal?: AbortSignal) =>
  api<ITransferDoc[]>(`/api/${col}`, { signal });

/** Одна запись: совпавшая по id обновляется, новая добавляется. Ничего не удаляется. */
export const putDoc = (col: TCollection, doc: ITransferDoc) =>
  api<unknown>(`/api/${col}/${encodeURIComponent(doc.id)}`, { method: 'PUT', body: doc.data });
