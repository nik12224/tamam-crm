import { z } from 'zod';
import {
  activeStages,
  DEFAULT_FUNNEL,
  FUNNEL_LIMITS,
  isBuiltInStage,
  isOwnStage,
  LOCKED_STAGES,
  STAGE_PALETTE,
  stageNameError,
} from '../domain/funnel';

/** Стадия в запросе: ключ, а от нейросети и название. Есть ли такая у человека, проверяет pickStage. */
export const stageRef = z.string().trim().min(1).max(FUNNEL_LIMITS.NAME);

const COLORS = new Set([...STAGE_PALETTE, ...DEFAULT_FUNNEL].map((s) => s.color));

const funnelStageSchema = z
  .object({
    key: z.string().refine((k) => isBuiltInStage(k) || isOwnStage(k), 'Неверный ключ стадии'),
    name: z.string().transform((v) => v.replace(/\s+/g, ' ').trim()),
    color: z.string().refine((c) => COLORS.has(c), 'Такого цвета нет'),
    waits: z.boolean(),
  })
  .strict()
  // у встроенных стадий метка «жду ответа» не настраивается
  .transform((s) => (isBuiltInStage(s.key) ? { ...s, waits: s.key === 'wrote' } : s));

export const funnelSchema = z
  .object({
    stages: z
      .array(funnelStageSchema)
      .max(DEFAULT_FUNNEL.length + FUNNEL_LIMITS.ACTIVE)
      .superRefine((stages, ctx) => {
        const keys = new Set(stages.map((s) => s.key));
        const fail = (message: string, path: number[] = []) =>
          ctx.addIssue({ code: 'custom', message, path });
        if (keys.size !== stages.length) fail('Стадия повторяется');
        if (LOCKED_STAGES.some((k) => !keys.has(k))) fail('Эту стадию нельзя убрать');
        if (activeStages(stages).length > FUNNEL_LIMITS.ACTIVE)
          fail(`Больше ${FUNNEL_LIMITS.ACTIVE} стадий нельзя`);
        stages.forEach((s, i) => {
          const error = stageNameError(s, stages);
          if (error) fail(error, [i]);
        });
      }),
    /** Убранная стадия → куда переезжают её лиды. */
    moves: z.record(z.string(), z.string()).default({}),
    /** Какую версию стадий человек правил: пока он правил, их могли поменять в другом месте. */
    was: z.number().int().min(0),
  })
  .strict();
export type TFunnelInput = z.infer<typeof funnelSchema>;
