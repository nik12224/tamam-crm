import { useState } from 'react';
import { stageBefore, type IFunnelStage, type TFunnel } from '../../../server/domain/funnel';
import { plural } from '../../../shared/lib/date';
import Button, { ui } from '../../../shared/ui/Button';
import Modal from '../../../shared/ui/Modal';
import s from './Stages.module.scss';

interface IStageMoveDialogProps {
  stage: IFunnelStage;
  stages: TFunnel;
  count: number;
  onMove: (to: string) => void;
  onClose: () => void;
}

/** Убирают стадию, на которой есть лиды: спрашиваем, куда их перенести. */
export default function StageMoveDialog({
  stage,
  stages,
  count,
  onMove,
  onClose,
}: IStageMoveDialogProps) {
  const rest = stages.filter((x) => x.key !== stage.key);
  const [to, setTo] = useState(() => stageBefore(stage.key, stages, rest));
  return (
    <Modal
      open
      onOpenChange={(o) => !o && onClose()}
      title={`Куда перенести ${count} ${plural(count, 'лида', 'лида', 'лидов')}?`}
      size="sm"
    >
      <div className={s.Stages__dialog}>
        <p>
          Они сейчас на стадии «{stage.name.trim()}». Ни один лид не потеряется, перенос запишется в
          историю.
        </p>
        <select
          className={ui.Button__input}
          aria-label="Куда перенести лидов"
          value={to}
          onChange={(e) => setTo(e.target.value)}
        >
          {rest
            .filter((x) => x.name.trim())
            .map((x) => (
              <option key={x.key} value={x.key}>
                {x.name}
              </option>
            ))}
        </select>
        <div className={s.Stages__dialogActions}>
          <Button variant="soft" onClick={onClose}>
            Отмена
          </Button>
          <Button variant="primary" onClick={() => onMove(to)}>
            Перенести и убрать
          </Button>
        </div>
      </div>
    </Modal>
  );
}
