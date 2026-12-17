import * as Dialog from '@radix-ui/react-dialog';
import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import {
  CHANNEL_LABELS,
  experienceHint,
  NICHE_LABELS,
  SALES_LABELS,
  SKILL_LABELS,
} from '../../server/domain/profileLabels';
import Button from '../../shared/ui/Button';
import Icon from '../../shared/ui/Icon';
import { setTourRunning } from '../tour/store';
import { useSaveSettings, useSettings, type IUserSettings } from '../settings/queries';
import { setWizardOpen, useWizardOpen } from './store';
import {
  StepClients,
  StepExperience,
  StepFunnel,
  StepIntro,
  StepNiche,
  type IDraft,
} from './StepViews';
import { LAST_STEP, STEP, STEP_COUNT, STEP_TITLES } from './steps';
import s from './Onboarding.module.scss';

const draftOf = (cur: IUserSettings): IDraft => ({
  name: cur.brandName,
  niche: cur.profile.niche,
  about: cur.profile.about,
  skill: cur.profile.skill,
  sales: cur.profile.sales,
  channels: cur.profile.channels,
  goal: cur.touchGoal,
});

/** Что не заполнено на шаге. Пусто: можно идти дальше. */
function problem(step: number, d: IDraft): string {
  if (step === STEP.INTRO && !d.name.trim()) return 'Напишите название. Его можно потом поменять.';
  if (step === STEP.NICHE && !d.niche) return 'Выберите нишу, чтобы советы были про ваше дело.';
  if (step === STEP.EXPERIENCE && (d.skill === null || d.sales === null))
    return 'Ответьте на оба вопроса: от них зависят советы.';
  return '';
}

/** Что сохраняем на шаге. null: сохранять нечего. */
function patchFor(step: number, d: IDraft, cur: IUserSettings) {
  switch (step) {
    case STEP.INTRO:
      return d.name.trim() === cur.brandName ? null : { brandName: d.name.trim() };
    case STEP.NICHE:
      return { profile: { niche: d.niche, about: d.about.trim() } };
    case STEP.EXPERIENCE:
      return { profile: { skill: d.skill, sales: d.sales } };
    case STEP.CLIENTS:
      return { profile: { channels: d.channels }, touchGoal: d.goal };
    case STEP.FUNNEL:
      return { profile: { onboarding: 'done' as const } };
    default:
      return null;
  }
}

/** Мастер первого входа: шесть шагов, каждое «Дальше» сохраняет ответы на сервере. */
export default function OnboardingWizard() {
  const open = useWizardOpen();
  return (
    <Dialog.Root open={open} onOpenChange={setWizardOpen}>
      <Dialog.Portal>
        <Dialog.Overlay className={s.Onboarding__overlay} data-glass-skip />
        {open && <WizardBody />}
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function WizardBody() {
  const cur = useSettings();
  const save = useSaveSettings();
  const navigate = useNavigate();
  const [step, setStep] = useState(0);
  const [draft, setDraft] = useState(() => draftOf(cur));
  const [error, setError] = useState('');
  const body = useRef<HTMLDivElement>(null);
  const set = (patch: Partial<IDraft>) => {
    setDraft((d) => ({ ...d, ...patch }));
    setError('');
  };

  useEffect(() => {
    body.current?.scrollTo({ top: 0 });
  }, [step]);

  const go = (n: number) => {
    setError('');
    setStep(n);
  };
  const next = () => {
    const bad = problem(step, draft);
    if (bad) return setError(bad);
    const patch = patchFor(step, draft, cur);
    if (!patch) return go(step + 1);
    save.mutate(patch, { onSuccess: () => go(step + 1) });
  };
  const skip = () =>
    save.mutate({ profile: { onboarding: 'skipped' } }, { onSuccess: () => setWizardOpen(false) });
  const finish = (after?: () => void) => {
    setWizardOpen(false);
    after?.();
  };

  const last = step === LAST_STEP;
  return (
    <Dialog.Content
      className={s.Onboarding__box}
      aria-describedby={undefined}
      data-glass-skip
      onInteractOutside={(e) => e.preventDefault()}
    >
      <header className={s.Onboarding__head}>
        <Button
          icon
          variant="soft"
          aria-label="Назад"
          disabled={step === 0 || save.isPending}
          onClick={() => go(step - 1)}
          className={s.Onboarding__back}
        >
          <Icon name="back" size={20} />
        </Button>
        <span className={s.Onboarding__count}>
          Шаг {step + 1} из {STEP_COUNT}
        </span>
        {!last && (
          <button
            type="button"
            className={s.Onboarding__skip}
            onClick={skip}
            disabled={save.isPending}
          >
            Пропустить
          </button>
        )}
      </header>
      <div className={s.Onboarding__bar} role="presentation">
        {STEP_TITLES.map((t, i) => (
          <i key={t} data-on={i <= step} />
        ))}
      </div>

      <div ref={body} className={s.Onboarding__body} data-no-swipe>
        <Dialog.Title className={s.Onboarding__title}>{STEP_TITLES[step]}</Dialog.Title>
        {step === STEP.INTRO && <StepIntro draft={draft} set={set} error={error} />}
        {step === STEP.NICHE && <StepNiche draft={draft} set={set} error={error} />}
        {step === STEP.EXPERIENCE && <StepExperience draft={draft} set={set} error={error} />}
        {step === STEP.CLIENTS && <StepClients draft={draft} set={set} error={error} />}
        {step === STEP.FUNNEL && <StepFunnel />}
        {last && <Summary draft={draft} />}
      </div>

      <footer className={s.Onboarding__foot}>
        {last ? (
          <>
            <Button
              variant="primary"
              className={s.Onboarding__next}
              onClick={() => finish(() => setTourRunning(true))}
            >
              Показать, как тут всё устроено
            </Button>
            <Button className={s.Onboarding__next} onClick={() => finish(() => navigate('/ai'))}>
              <Icon name="ai" size={16} />
              Подключить нейросеть
            </Button>
            <button type="button" className={s.Onboarding__skip} onClick={() => finish()}>
              Закрыть
            </button>
          </>
        ) : (
          <Button
            variant="primary"
            className={s.Onboarding__next}
            onClick={next}
            loading={save.isPending}
          >
            {step === STEP.FUNNEL ? 'Готово' : 'Дальше'}
          </Button>
        )}
      </footer>
    </Dialog.Content>
  );
}

function Summary({ draft }: { draft: IDraft }) {
  const rows: [string, string][] = [
    ['Название', draft.name],
    ['Ниша', draft.niche ? NICHE_LABELS[draft.niche] : 'не выбрана'],
    ['Навык', draft.skill === null ? 'не отвечали' : SKILL_LABELS[draft.skill]!],
    ['Продажи', draft.sales === null ? 'не отвечали' : SALES_LABELS[draft.sales]!],
    [
      'Каналы',
      draft.channels.length
        ? draft.channels.map((c) => CHANNEL_LABELS[c]).join(', ')
        : 'не выбраны',
    ],
    ['Касаний в день', String(draft.goal)],
  ];
  const hint = experienceHint(draft.skill, draft.sales);
  return (
    <>
      <p className={s.Onboarding__lead}>
        Профиль готов. CRM запомнила его, и нейросеть, которую вы подключите, сразу прочитает его.
      </p>
      <dl className={s.Onboarding__summary}>
        {rows.map(([k, v]) => (
          <div key={k}>
            <dt>{k}</dt>
            <dd>{v}</dd>
          </div>
        ))}
      </dl>
      {hint && (
        <div className={s.Onboarding__note}>
          <b>С чего начать</b>
          <p>{hint}</p>
        </div>
      )}
      <ol className={s.Onboarding__next3}>
        <li>Сначала посмотрите короткую экскурсию по CRM.</li>
        <li>Потом подключите нейросеть: она узнает, чем вы занимаетесь.</li>
      </ol>
    </>
  );
}
