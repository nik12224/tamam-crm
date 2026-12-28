import type { TLeadDto } from '../../../shared/api/types';
import { stageMeta } from '../../../shared/config/stages';
import { useFunnel } from '../../stages/queries';
import s from './StageBadge.module.scss';

export default function StageBadge({ lead }: { lead: Pick<TLeadDto, 'stage' | 'client'> }) {
  const { label, color } = stageMeta(lead, useFunnel());
  return (
    <span className={s.StageBadge__badge}>
      <i style={{ background: color }} />
      {label}
    </span>
  );
}
