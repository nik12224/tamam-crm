import { describe, expect, it } from 'vitest';
import { funnelSchema } from '../../server/validation/funnel';
import type { TLeadDto } from '../../shared/api/types';
import { DEFAULT_FUNNEL } from '../../shared/config/stages';
import {
  addStage,
  canShift,
  newStage,
  patchStage,
  removeStage,
  resetStages,
  shiftStage,
  stageCounts,
  wrongStage,
  type IStagesDraft,
} from './draft';

const START: IStagesDraft = { stages: DEFAULT_FUNNEL, moves: {} };
const keys = (d: IStagesDraft) => d.stages.map((s) => s.key);
const lead = (stage: string, client = false) => ({ stage, client }) as TLeadDto;

describe('правка стадий', () => {
  it('новая встаёт перед «Ждём оплату», без названия не сохранить, с названием сервер принимает', () => {
    const own = newStage();
    const d = addStage(START, own);
    expect(keys(d).slice(-4)).toEqual([own.key, 'paid', 'pause', 'lost']);
    expect(wrongStage(d.stages)?.key).toBe(own.key);
    const named = patchStage(d, own.key, { name: 'Замер' });
    expect(wrongStage(named.stages)).toBeUndefined();
    expect(funnelSchema.safeParse({ ...named, was: 0 }).success).toBe(true);
  });

  it('двигаются только средние стадии и не дальше своих границ', () => {
    expect(keys(shiftStage(START, 'offer', -1)).slice(2, 5)).toEqual(['replied', 'offer', 'diag']);
    expect(keys(shiftStage(START, 'offer', -9))[1]).toBe('offer');
    expect(keys(shiftStage(START, 'wrote', 9)).slice(4, 6)).toEqual(['wrote', 'paid']);
    for (const key of ['new', 'paid', 'pause', 'lost'])
      expect(shiftStage(START, key, 1)).toBe(START);
    expect(canShift(DEFAULT_FUNNEL, 'wrote')).toEqual({ up: false, down: true });
    expect(canShift(DEFAULT_FUNNEL, 'offer')).toEqual({ up: true, down: false });
  });

  it('убрали подряд две стадии: лиды первой уходят туда же, куда и второй', () => {
    const d = removeStage(removeStage(START, 'offer', 'diag'), 'diag', 'replied');
    expect(d.moves).toEqual({ offer: 'replied', diag: 'replied' });
    const counts = stageCounts([lead('offer'), lead('diag'), lead('paid', true)], d.moves);
    expect([...counts]).toEqual([['replied', 2]]);
  });

  it('возврат к начальным: лиды своих стадий уходят на предыдущую', () => {
    const own = { ...newStage(), name: 'Замер' };
    const saved = addStage(START, own).stages;
    expect(resetStages(saved)).toEqual({ stages: DEFAULT_FUNNEL, moves: { [own.key]: 'offer' } });
  });
});
