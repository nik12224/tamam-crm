import { useRef, type ReactNode } from 'react';
import { SETTINGS, type TChannel, type TNiche } from '../../server/domain/userSettings';
import {
  experienceHint,
  SALES_HINTS,
  SALES_LABELS,
  SKILL_HINTS,
  SKILL_LABELS,
} from '../../server/domain/profileLabels';
import Button, { ui } from '../../shared/ui/Button';
import Icon from '../../shared/ui/Icon';
import { toast } from '../../shared/ui/toast';
import { fileToLogo } from '../settings/logo';
import { useSaveSettings, useSettings } from '../settings/queries';
import { useFunnel } from '../stages/queries';
import { activeStages, stageName } from '../../shared/config/stages';
import { CHANNEL_OPTIONS, MIN_ABOUT_HINT, NICHE_OPTIONS, STAGE_HINTS } from './steps';
import s from './Onboarding.module.scss';

export interface IDraft {
  name: string;
  niche: TNiche | '';
  about: string;
  skill: number | null;
  sales: number | null;
  channels: TChannel[];
  goal: number;
}
export type TSetDraft = (patch: Partial<IDraft>) => void;

interface IViewProps {
  draft: IDraft;
  set: TSetDraft;
  error: string;
}

const Error = ({ text }: { text: string }) =>
  text ? (
    <p className={s.Onboarding__error} role="alert">
      {text}
    </p>
  ) : null;

/** Один вопрос с вариантами-карточками: выбирается ровно один. */
function Choice({
  label,
  options,
  hints,
  value,
  onPick,
}: {
  label: string;
  options: readonly string[];
  hints: readonly string[];
  value: number | null;
  onPick: (v: number) => void;
}) {
  return (
    <div role="radiogroup" aria-label={label} className={s.Onboarding__cards}>
      {options.map((o, i) => (
        <button
          key={o}
          type="button"
          role="radio"
          aria-checked={value === i}
          className={s.Onboarding__card}
          onClick={() => onPick(i)}
        >
          <b>{o}</b>
          <span>{hints[i]}</span>
          {value === i && <Icon name="check" size={18} />}
        </button>
      ))}
    </div>
  );
}

const Block = ({ title, children }: { title: string; children: ReactNode }) => (
  <section className={s.Onboarding__block}>
    <h3>{title}</h3>
    {children}
  </section>
);

export function StepIntro({ draft, set, error }: IViewProps) {
  const cur = useSettings();
  const save = useSaveSettings();
  const file = useRef<HTMLInputElement>(null);
  const pick = async (f: File | undefined) => {
    if (!f) return;
    try {
      save.mutate({ brandLogo: await fileToLogo(f) });
    } catch (e) {
      toast.show((e as Error).message);
    }
    if (file.current) file.current.value = '';
  };
  return (
    <>
      <p className={s.Onboarding__lead}>
        Ответьте на несколько вопросов: CRM подстроится под вас, а нейросеть, когда вы её
        подключите, сразу будет знать, с кем работает.
      </p>
      <div className={s.Onboarding__logoRow}>
        <i className={s.Onboarding__logo}>
          {cur.brandLogo ? (
            <img src={cur.brandLogo} alt="" width={56} height={56} />
          ) : (
            (draft.name.trim() || cur.brandName).slice(0, 1).toUpperCase()
          )}
        </i>
        <div className={s.Onboarding__logoBtns}>
          <input
            ref={file}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            hidden
            onChange={(e) => void pick(e.target.files?.[0])}
          />
          <Button size="sm" onClick={() => file.current?.click()} loading={save.isPending}>
            Загрузить логотип
          </Button>
          {cur.brandLogo ? (
            <Button size="sm" onClick={() => save.mutate({ brandLogo: '' })}>
              Без логотипа
            </Button>
          ) : (
            <small>Можно и без логотипа</small>
          )}
        </div>
      </div>
      <label className={s.Onboarding__field}>
        <span>Как называется ваша студия или компания</span>
        <input
          className={ui.Button__input}
          maxLength={SETTINGS.BRAND_MAX}
          value={draft.name}
          autoComplete="organization"
          onChange={(e) => set({ name: e.target.value })}
        />
      </label>
      <Error text={error} />
    </>
  );
}

export function StepNiche({ draft, set, error }: IViewProps) {
  return (
    <>
      <Block title="Ваша ниша">
        <div role="radiogroup" aria-label="Ниша" className={s.Onboarding__tiles}>
          {NICHE_OPTIONS.map((n) => (
            <button
              key={n.value}
              type="button"
              role="radio"
              aria-checked={draft.niche === n.value}
              className={s.Onboarding__tile}
              onClick={() => set({ niche: n.value })}
            >
              {n.label}
            </button>
          ))}
        </div>
      </Block>
      <label className={s.Onboarding__field}>
        <span>Чем занимаетесь своими словами</span>
        <textarea
          className={ui.Button__input}
          rows={4}
          maxLength={SETTINGS.ABOUT_MAX}
          value={draft.about}
          placeholder="Например: делаю сайты и калькуляторы для кофеен и барбершопов в Баку"
          onChange={(e) => set({ about: e.target.value })}
        />
        <small>
          {MIN_ABOUT_HINT} ({draft.about.length} из {SETTINGS.ABOUT_MAX})
        </small>
      </label>
      <Error text={error} />
    </>
  );
}

export function StepExperience({ draft, set, error }: IViewProps) {
  const hint = experienceHint(draft.skill, draft.sales);
  return (
    <>
      <Block title="Ваш навык в своём деле">
        <Choice
          label="Навык в своём деле"
          options={SKILL_LABELS}
          hints={SKILL_HINTS}
          value={draft.skill}
          onPick={(skill) => set({ skill })}
        />
      </Block>
      <Block title="Опыт в продажах">
        <Choice
          label="Опыт в продажах"
          options={SALES_LABELS}
          hints={SALES_HINTS}
          value={draft.sales}
          onPick={(sales) => set({ sales })}
        />
      </Block>
      <div className={s.Onboarding__note} aria-live="polite">
        <b>Что это изменит</b>
        <p>{hint ?? 'Ответьте на оба вопроса, и CRM подскажет, с чего лучше начать.'}</p>
      </div>
      <Error text={error} />
    </>
  );
}

export function StepClients({ draft, set, error }: IViewProps) {
  const toggle = (c: TChannel) =>
    set({
      channels: draft.channels.includes(c)
        ? draft.channels.filter((x) => x !== c)
        : [...draft.channels, c],
    });
  return (
    <>
      <Block title="Где общаетесь с клиентами">
        <div className={`${s.Onboarding__tiles} ${s.Onboarding__tiles4}`}>
          {CHANNEL_OPTIONS.map((c) => (
            <button
              key={c.value}
              type="button"
              aria-pressed={draft.channels.includes(c.value)}
              className={s.Onboarding__tile}
              onClick={() => toggle(c.value)}
            >
              <Icon name={c.icon} size={18} />
              {c.label}
            </button>
          ))}
        </div>
        <small className={s.Onboarding__small}>
          Для выбранных каналов в строках дел будут кнопки связи.
        </small>
      </Block>
      <Block title="Сколько касаний в день">
        <div role="radiogroup" aria-label="Норма касаний" className={s.Onboarding__segments}>
          {SETTINGS.TOUCH_GOAL_PRESETS.map((n) => (
            <button
              key={n}
              type="button"
              role="radio"
              aria-checked={draft.goal === n}
              className={s.Onboarding__segment}
              onClick={() => set({ goal: n })}
            >
              {n}
            </button>
          ))}
        </div>
        <small className={s.Onboarding__small}>
          Касание это сообщение, звонок или дожим. Новичку хватит 20 в день, потом можно больше.
          Изменить можно в «Настройках».
        </small>
      </Block>
      <Error text={error} />
    </>
  );
}

export function StepFunnel() {
  const funnel = useFunnel();
  return (
    <>
      <p className={s.Onboarding__lead}>
        Каждый клиент проходит одни и те же этапы. Перетаскивайте лида по воронке или меняйте стадию
        в его карточке.
      </p>
      <ol className={s.Onboarding__funnel}>
        {activeStages(funnel).map((st, i) => (
          <li key={st.key}>
            <span className={s.Onboarding__num}>{i + 1}</span>
            <div>
              <b>{st.name}</b>
              {STAGE_HINTS[st.key] && <small>{STAGE_HINTS[st.key]}</small>}
            </div>
          </li>
        ))}
      </ol>
      <p className={s.Onboarding__small}>
        Если клиент молчит или отказал, переведите его в «{stageName('pause', funnel)}» или «
        {stageName('lost', funnel)}». Он останется в базе, к нему можно вернуться. Названия и
        порядок стадий можно поменять в «Настройках».
      </p>
    </>
  );
}
