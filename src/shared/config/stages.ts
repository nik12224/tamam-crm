import {
  activeStages,
  closedStages,
  DEFAULT_FUNNEL,
  stageName,
  type IFunnelStage,
  type TFunnel,
} from '../../server/domain/funnel';
import { CLIENT_LABEL } from '../../server/domain/stages';

export { activeStages, CLIENT_LABEL, closedStages, DEFAULT_FUNNEL, stageName };
export type { IFunnelStage, TFunnel };

/** Цвет клиента: он уже не в воронке, поэтому фирменный, а не цвет стадии. */
const CLIENT_COLOR = 'var(--teal)';

interface IStaged {
  stage: string;
  client: boolean;
}

/** Что написать и каким цветом отметить: стадия лида или «Клиент», если он уже заплатил. */
export const stageMeta = (l: IStaged, funnel: TFunnel): { label: string; color: string } =>
  l.client
    ? { label: CLIENT_LABEL, color: CLIENT_COLOR }
    : {
        label: stageName(l.stage, funnel),
        color: funnel.find((s) => s.key === l.stage)?.color ?? 'var(--muted)',
      };
