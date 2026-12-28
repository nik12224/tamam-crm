import {
  activeStages,
  DEFAULT_FUNNEL,
  isBuiltInStage,
  PINNED_STAGES,
  stageBefore,
  stageNameError,
  type IFunnelStage,
  type TFunnel,
} from '../../server/domain/funnel';
import type { TLeadDto } from '../../shared/api/types';

/** Правка стадий до «Сохранить»: сам список и куда переедут лиды убранных стадий. */
export interface IStagesDraft {
  stages: TFunnel;
  moves: Record<string, string>;
}

const OWN_COLOR = '#EC4899';
const KEY_LENGTH = 8;

export const newStage = (): IFunnelStage => ({
  key: `own_${crypto.randomUUID().slice(0, KEY_LENGTH)}`,
  name: '',
  color: OWN_COLOR,
  waits: false,
});

export const patchStage = (
  d: IStagesDraft,
  key: string,
  patch: Partial<IFunnelStage>,
): IStagesDraft => ({
  ...d,
  stages: d.stages.map((s) => (s.key === key ? { ...s, ...patch } : s)),
});

/** Новая встаёт перед «Ждём оплату». */
export const addStage = (d: IStagesDraft, stage: IFunnelStage): IStagesDraft => ({
  ...d,
  stages: d.stages.flatMap((s) => (s.key === 'paid' ? [stage, s] : [s])),
});

/** Сдвигает стадию на by мест. «Новый» остаётся первым, «Ждём оплату» последней. */
export function shiftStage(d: IStagesDraft, key: string, by: number): IStagesDraft {
  const from = d.stages.findIndex((s) => s.key === key);
  const last = d.stages.findIndex((s) => s.key === 'paid') - 1;
  const to = Math.max(1, Math.min(last, from + by));
  if (from < 0 || PINNED_STAGES.includes(key) || to === from) return d;
  const stages = [...d.stages];
  stages.splice(to, 0, ...stages.splice(from, 1));
  return { ...d, stages };
}

/** Убирает стадию, её лиды (и те, кого уже решили перенести на неё) уходят на to. */
export function removeStage(d: IStagesDraft, key: string, to: string): IStagesDraft {
  const moves = Object.fromEntries(
    Object.entries(d.moves).map(([from, target]) => [from, target === key ? to : target]),
  );
  return { stages: d.stages.filter((s) => s.key !== key), moves: { ...moves, [key]: to } };
}

/** Стадии как были сначала. Лиды со своих стадий уходят на предыдущую. */
export function resetStages(saved: TFunnel): IStagesDraft {
  const own = saved.filter((s) => !isBuiltInStage(s.key));
  return {
    stages: DEFAULT_FUNNEL,
    moves: Object.fromEntries(
      own.map((s) => [s.key, stageBefore(s.key, saved, DEFAULT_FUNNEL)] as const),
    ),
  };
}

/** Сколько лидов будет на каждой стадии после сохранения. Клиенты в воронке не стоят. */
export function stageCounts(
  leads: readonly TLeadDto[],
  moves: IStagesDraft['moves'],
): Map<string, number> {
  const counts = new Map<string, number>();
  for (const l of leads) {
    if (l.client) continue;
    const key = moves[l.stage] ?? l.stage;
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return counts;
}

/** Первая стадия с неверным названием. */
export const wrongStage = (stages: TFunnel): IFunnelStage | undefined =>
  stages.find((s) => stageNameError(s, stages));

export const sameStages = (a: TFunnel, b: TFunnel): boolean =>
  JSON.stringify(a) === JSON.stringify(b);

/** Можно ли сдвинуть выше и ниже. */
export function canShift(stages: TFunnel, key: string): { up: boolean; down: boolean } {
  const active = activeStages(stages);
  const i = active.findIndex((s) => s.key === key);
  return { up: i > 1, down: i < active.length - 2 };
}
