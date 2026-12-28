import * as Accordion from '@radix-ui/react-accordion';
import { useId, type CSSProperties } from 'react';
import {
  FUNNEL_LIMITS,
  isClosedStage,
  isOwnStage,
  LOCKED_STAGES,
  PINNED_STAGES,
  STAGE_PALETTE,
  stageNameError,
  type IFunnelStage,
  type TFunnel,
} from '../../../server/domain/funnel';
import Button, { ui } from '../../../shared/ui/Button';
import Icon from '../../../shared/ui/Icon';
import { canShift } from '../draft';
import { dragRow } from '../dragRow';
import s from './Stages.module.scss';

/** Что CRM делает на этих стадиях сама: поэтому убрать их нельзя. */
const ROLE: Record<string, string> = {
  new: 'Сюда попадают новые лиды',
  wrote: 'Ставит «Жду ответа» и считает касание',
  paid: 'Предлагает проект, после оплаты лид станет клиентом',
  pause: 'Лид отдыхает, в «Сегодня» не приходит',
  lost: 'Работа с лидом закончена',
};
const ARROWS: Record<string, number> = { ArrowUp: -1, ArrowDown: 1 };

interface IStageRowProps {
  stage: IFunnelStage;
  stages: TFunnel;
  count: number;
  onChange: (patch: Partial<IFunnelStage>) => void;
  onShift: (by: number) => void;
  onRemove: () => void;
}

/** Строка стадии: ручка, название и число лидов, внутри правка. */
export default function StageRow({
  stage,
  stages,
  count,
  onChange,
  onShift,
  onRemove,
}: IStageRowProps) {
  const errorId = useId();
  const error = stageNameError(stage, stages);
  const name = stage.name.trim() || 'Без названия';
  const role = ROLE[stage.key] ?? (stage.waits ? 'Ставит «Жду ответа»' : '');
  const pinned = PINNED_STAGES.includes(stage.key);
  const can = canShift(stages, stage.key);
  return (
    <Accordion.Item
      value={stage.key}
      className={s.Stages__row}
      style={{ '--stage': stage.color } as CSSProperties}
      data-row
    >
      <Accordion.Header className={s.Stages__head}>
        {pinned ? (
          <span className={s.Stages__lock} title="Место этой стадии не меняется">
            <Icon name="lock" size={16} />
          </span>
        ) : (
          <button
            type="button"
            className={s.Stages__grip}
            aria-label={`Переставить «${name}»: потяните или нажмите стрелку вверх или вниз`}
            onPointerDown={(e) => dragRow(e, onShift)}
            onKeyDown={(e) => {
              const by = ARROWS[e.key];
              if (!by) return;
              // стрелки внутри аккордеона иначе переводят фокус на соседнюю строку
              e.preventDefault();
              e.stopPropagation();
              onShift(by);
            }}
          >
            <Icon name="grip" size={18} />
          </button>
        )}
        <Accordion.Trigger className={s.Stages__open}>
          <i className={s.Stages__dot} />
          <span className={s.Stages__name}>
            <b>{name}</b>
            {role && <small>{role}</small>}
          </span>
          <span className={s.Stages__count} title="Сколько лидов на стадии">
            {count}
          </span>
          <Icon name="down" size={16} />
        </Accordion.Trigger>
      </Accordion.Header>
      <Accordion.Content className={s.Stages__content}>
        <div className={s.Stages__edit}>
          <label className={s.Stages__field}>
            <span>Название</span>
            <input
              className={ui.Button__input}
              value={stage.name}
              maxLength={FUNNEL_LIMITS.NAME}
              autoComplete="off"
              autoFocus={isOwnStage(stage.key) && stage.name === ''}
              aria-invalid={error !== '' || undefined}
              aria-describedby={errorId}
              onChange={(e) => onChange({ name: e.target.value })}
            />
          </label>
          <p id={errorId} className={s.Stages__error} role="alert">
            {error}
          </p>
          <div className={s.Stages__colors} role="group" aria-label="Цвет">
            {STAGE_PALETTE.map((c) => (
              <button
                key={c.color}
                type="button"
                aria-label={c.name}
                title={c.name}
                aria-pressed={c.color === stage.color}
                style={{ '--stage': c.color } as CSSProperties}
                onClick={() => onChange({ color: c.color })}
              >
                <i />
              </button>
            ))}
          </div>
          {isOwnStage(stage.key) && (
            <label className={s.Stages__check}>
              <input
                type="checkbox"
                checked={stage.waits}
                onChange={(e) => onChange({ waits: e.target.checked })}
              />
              <span>
                На этой стадии жду ответа клиента
                <small>CRM сама поставит метку «Жду ответа»</small>
              </span>
            </label>
          )}
          {(!pinned || !LOCKED_STAGES.includes(stage.key)) && (
            <div className={s.Stages__actions}>
              <Button variant="soft" disabled={!can.up} onClick={() => onShift(-1)}>
                Выше
              </Button>
              <Button variant="soft" disabled={!can.down} onClick={() => onShift(1)}>
                Ниже
              </Button>
              {!LOCKED_STAGES.includes(stage.key) && (
                <Button variant="soft" className={s.Stages__remove} onClick={onRemove}>
                  Убрать стадию
                </Button>
              )}
            </div>
          )}
          {LOCKED_STAGES.includes(stage.key) && !isClosedStage(stage.key) && (
            <p className={s.Stages__hint}>
              Эту стадию нельзя убрать: на ней держится работа CRM. Название и цвет любые.
            </p>
          )}
        </div>
      </Accordion.Content>
    </Accordion.Item>
  );
}
