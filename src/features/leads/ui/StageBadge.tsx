import type { TLeadDto } from '../../../shared/api/types';
import { STAGE_COLORS, STAGE_SHORT } from '../../../shared/config/stages';
import s from './StageBadge.module.scss';

export default function StageBadge({ stage }: { stage: TLeadDto['stage'] }) {
  return (
    <span className={s.StageBadge__badge}>
      <i style={{ background: STAGE_COLORS[stage] }} />
      {STAGE_SHORT[stage]}
    </span>
  );
}
