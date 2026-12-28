/**
 * «Мои успехи» для наставника: цифры, по которым нейросеть проверяет человека.
 * Только факты из CRM, без готовых советов: выводы делает сама нейросеть по роли наставника.
 */
import { getUserSettings } from '../auth/store';
import { MS_PER_DAY } from '../config/time';
import { isClient, type TLeadRecord } from '../domain/lead';
import { funnelStage, isClosedStage, stageName, type TFunnel } from '../domain/funnel';
import { isoDay } from '../lib/time';
import type { IDemoOpen, ITouch } from '../repositories/types';
import { need, type IAiContext } from './aiActions';

/** Сколько дней показываем по касаниям. */
export const PROGRESS_DAYS = 7;
/** Лид в работе без изменений дольше стольких дней считается заброшенным. */
export const STALE_DAYS = 7;
/** Сколько заброшенных лидов перечисляем по именам. */
export const STALE_LIST = 5;

export interface IProgressInput {
  leads: readonly TLeadRecord[];
  touches: readonly ITouch[];
  demoOpens: readonly IDemoOpen[];
  goal: number;
  funnel: TFunnel;
  now: number;
  tz: string;
}

/** Последние days дат в поясе человека, от старой к сегодняшней. */
function lastDays(tz: string, now: number, days: number): string[] {
  const out: string[] = [];
  for (let i = days - 1; i >= 0; i -= 1) out.push(isoDay(tz, now - i * MS_PER_DAY));
  return [...new Set(out)];
}

export function buildProgress({
  leads,
  touches,
  demoOpens,
  goal,
  funnel,
  now,
  tz,
}: IProgressInput) {
  const today = isoDay(tz, now);
  const days = lastDays(tz, now, PROGRESS_DAYS);
  const perDay = new Map(days.map((d) => [d, 0]));
  for (const t of touches) {
    const d = isoDay(tz, t.at);
    if (perDay.has(d)) perDay.set(d, (perDay.get(d) ?? 0) + 1);
  }
  const byDay = days.map((date) => {
    const count = perDay.get(date) ?? 0;
    return { date, touches: count, goalMet: count >= goal };
  });
  const todayTouches = perDay.get(today) ?? 0;

  // Серия: дни подряд с нормой до сегодняшнего; сегодня входит, если норма уже есть (день ещё идёт).
  let streak = 0;
  for (let i = byDay.length - 1; i >= 0; i -= 1) {
    const day = byDay[i]!;
    if (day.goalMet) streak += 1;
    else if (day.date !== today) break;
  }

  const stageOf = (l: TLeadRecord): string => funnelStage(l, funnel);
  const open = leads.filter((l) => !isClosedStage(stageOf(l)));
  // клиенты из воронки ушли, но их шаги со сроком остаются делами человека
  const active = open.filter((l) => !isClient(l));
  const staleBefore = now - STALE_DAYS * MS_PER_DAY;
  const stale = active.filter((l) => l.updated < staleBefore).sort((a, b) => a.updated - b.updated);
  const weekAgo = now - PROGRESS_DAYS * MS_PER_DAY;

  return {
    today: {
      date: today,
      touches: todayTouches,
      goal,
      left: Math.max(0, goal - todayTouches),
      goalMet: todayTouches >= goal,
    },
    week: {
      touches: byDay.reduce((s, d) => s + d.touches, 0),
      goal: goal * byDay.length,
      daysGoalMet: byDay.filter((d) => d.goalMet).length,
      streakDays: streak,
      byDay,
      newLeads: leads.filter((l) => l.created >= weekAgo).length,
      demoOpens: demoOpens.filter((o) => o.at >= weekAgo).length,
    },
    pipeline: {
      total: leads.length,
      active: active.length,
      clients: open.length - active.length,
      byStage: funnel.map(({ key, name }) => ({
        stage: key,
        label: name,
        count: leads.filter((l) => stageOf(l) === key && !isClient(l)).length,
      })),
    },
    attention: {
      overdue: open.filter((l) => l.nextDate && l.nextDate < today).length,
      dueToday: open.filter((l) => l.nextDate === today).length,
      noStep: active.filter((l) => !l.nextDate).length,
      waitingReply: active.filter((l) => l.waitingSince !== null).length,
      staleCount: stale.length,
      stale: stale.slice(0, STALE_LIST).map((l) => ({
        id: l.id,
        name: l.name,
        stage: stageName(stageOf(l), funnel),
        daysSilent: Math.floor((now - l.updated) / MS_PER_DAY),
      })),
    },
    note: `Касание: выполненный шаг «Написать», «Созвон» или «Дожим» либо перевод лида в «${stageName('wrote', funnel)}». Заброшенный: лид в работе без изменений дольше ${STALE_DAYS} дней.`,
  };
}

export async function getProgress(ctx: IAiContext) {
  need(ctx, 'read');
  const now = Date.now();
  const from = now - (PROGRESS_DAYS + 1) * MS_PER_DAY;
  const [leads, touches, demoOpens, settings, { stages }] = await Promise.all([
    ctx.repos.leads.list(),
    ctx.repos.touches.since(from),
    ctx.repos.demo.opensSince(from),
    getUserSettings(ctx.db, ctx.token.ownerId),
    ctx.repos.funnel.get(),
  ]);
  return buildProgress({
    leads,
    touches,
    demoOpens,
    goal: settings.touchGoal,
    funnel: stages,
    now,
    tz: ctx.tz,
  });
}
