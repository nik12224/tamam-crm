/**
 * Лид становится клиентом, когда по его проекту пришли первые деньги. Сам признак не хранится:
 * его считает репозиторий по оплатам. Здесь только стадия и запись в истории лида.
 */
import type { IProject } from '../domain/project';
import { normalizeStage } from '../domain/stages';
import type { IRepositories } from '../repositories/types';
import { patchLead, type IChangeContext } from './leadService';

const gotMoney = (p: IProject | null): boolean =>
  p !== null && p.payments.some((x) => x.paidAt !== null);

/**
 * Вызывать после записи проекта или оплаты. before: проект до записи (null, если его только что
 * создали или привязали к лиду). Остаток и повторное нажатие ничего не меняют: важны только первые деньги.
 */
export async function syncClient(
  repos: Pick<IRepositories, 'leads' | 'funnel'>,
  before: IProject | null,
  after: IProject | null,
  at: Omit<IChangeContext, 'stages'>,
  /** Пометка автора в истории, например « (ИИ: Claude)». */
  mark = '',
): Promise<void> {
  if (!after?.leadId || gotMoney(before) === gotMoney(after)) return;
  const lead = await repos.leads.get(after.leadId);
  if (!lead) return;
  const paid = gotMoney(after);
  // отметку сняли, а лид уже на другой стадии: он и так в воронке
  if (!paid && normalizeStage(lead.stage) !== 'paid') return;
  const text = paid
    ? 'Первая оплата получена: теперь это клиент'
    : 'Отметка об оплате снята: снова ждём оплату';
  const note = { at: at.stamp, text: `${text}${mark}` };
  const ctx = { ...at, stages: (await repos.funnel.get()).stages };
  await repos.leads.save([patchLead(lead, paid ? { stage: 'paid' } : {}, ctx, [note])]);
}
