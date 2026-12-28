import { HTTP_STATUS } from '../config/http';
import {
  arrangeFunnel,
  funnelStage,
  stageBefore,
  stageName,
  type IFunnelStage,
  type IFunnelState,
  type TFunnel,
} from '../domain/funnel';
import { HttpError } from '../lib/http';
import type { IFunnelRepository } from '../repositories/types';
import type { TFunnelInput } from '../validation/funnel';

/** Стадия по ключу или по названию (нейросеть может назвать словами). Нет такой: понятная ошибка. */
export function pickStage(value: string, funnel: TFunnel): string {
  const name = value.trim().toLowerCase();
  const found =
    funnel.find((s) => s.key === value) ?? funnel.find((s) => s.name.toLowerCase() === name);
  if (found) return found.key;
  const list = funnel.map((s) => `${s.key} «${s.name}»`).join(', ');
  throw new HttpError(HTTP_STATUS.UNPROCESSABLE_ENTITY, 'no_stage', {
    message: `Такой стадии нет. Есть: ${list}.`,
  });
}

type TStaged = Parameters<typeof funnelStage>[0];

/** Лиды на этой стадии, как их видит человек. */
export function onStage<T extends TStaged>(leads: readonly T[], value: string, funnel: TFunnel) {
  const key = pickStage(value, funnel);
  return leads.filter((l) => funnelStage(l, funnel) === key);
}
/** Лиды на всех остальных стадиях: только их и нужно переводить. */
export function offStage<T extends TStaged>(leads: readonly T[], value: string, funnel: TFunnel) {
  const key = pickStage(value, funnel);
  return leads.filter((l) => funnelStage(l, funnel) !== key);
}

/**
 * Новые стадии человека. Лиды убранных стадий переезжают туда, куда он выбрал, а если не выбрал
 * (пока он правил, на стадию кто-то попал), то на предыдущую. Это не касание: человек им не писал.
 */
export async function saveFunnel(
  repo: IFunnelRepository,
  input: TFunnelInput,
  at: { now: number; stamp: string },
): Promise<IFunnelState> {
  const old = await repo.get();
  if (old.updated !== input.was) throw new HttpError(HTTP_STATUS.CONFLICT, 'stages_changed', old);
  const stages: IFunnelStage[] = arrangeFunnel(input.stages);
  const has = (key: string | undefined): key is string => stages.some((s) => s.key === key);
  const moves = old.stages
    .filter((s) => !has(s.key))
    .map((s) => {
      const chosen = input.moves[s.key];
      const to = has(chosen) ? chosen : stageBefore(s.key, old.stages, stages);
      return {
        from: s.key,
        to,
        text: `Стадия: ${s.name} → ${stageName(to, stages)} (стадию «${s.name}» убрали)`,
      };
    });
  await repo.save(stages, moves, at);
  return { stages, updated: at.now };
}
