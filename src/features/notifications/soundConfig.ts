import type { TSoundKind } from '../../server/domain/userSettings';
export type { TSoundKind };

/** Звуки уведомления: современные мягкие варианты. Правим числа тут. */
export interface IVoice {
  /** Частота, Гц. */
  freq: number;
  /** Куда плавно уходит высота за первую часть ноты (Гц), если нужен «кап». */
  glideTo?: number;
  /** Когда начинается, секунды. */
  at: number;
  /** Сколько звучит, секунды. */
  ring: number;
  gain: number;
  wave: OscillatorType;
  /** Атака, секунды: чем длиннее, тем мягче. */
  attack: number;
  /** Срез верхов, Гц: теплее и без «звона». */
  cutoff: number;
  /** Тихий тон на октаву ниже для плотности, 0..1. */
  sub?: number;
  /** Обертоны: [во сколько раз выше основного, громкость, во сколько раз короче звучит]. */
  partials?: readonly (readonly [number, number, number])[];
  /** FM «электропианино»: частота модулятора к основной и сила вначале (быстро затухает). */
  fm?: { ratio: number; index: number };
}

export interface IPreset {
  title: string;
  hint: string;
  master: number;
  echo: { delay: number; feedback: number; send: number; cutoff: number };
  voices: readonly IVoice[];
}

export const DEFAULT_SOUND_KIND: TSoundKind = 'epiano';

/* eslint-disable @typescript-eslint/no-magic-numbers -- таблица звуков: числа здесь и есть данные */
const note = (freq: number, at: number, over: Partial<IVoice> = {}): IVoice => ({
  freq,
  at,
  ring: 0.5,
  gain: 0.7,
  wave: 'sine',
  attack: 0.004,
  cutoff: 4000,
  ...over,
});

export const PRESETS: Record<TSoundKind, IPreset> = {
  drop: {
    title: 'Капля',
    hint: 'короткий водяной «блюп»',
    master: 0.4,
    echo: { delay: 0.11, feedback: 0.22, send: 0.2, cutoff: 2600 },
    voices: [
      note(520, 0, { glideTo: 1040, ring: 0.26, gain: 0.8, cutoff: 3600 }),
      note(780, 0.12, { glideTo: 1560, ring: 0.34, gain: 0.55, cutoff: 3600 }),
    ],
  },
  glow: {
    title: 'Свет',
    hint: 'воздушный аккорд, долго тает',
    master: 0.28,
    echo: { delay: 0.19, feedback: 0.42, send: 0.4, cutoff: 2400 },
    voices: [
      note(659.25, 0, { ring: 1.3, gain: 0.55, attack: 0.03, cutoff: 3000, sub: 0.2 }),
      note(830.61, 0.09, { ring: 1.25, gain: 0.5, attack: 0.03, cutoff: 3000 }),
      note(987.77, 0.18, { ring: 1.4, gain: 0.5, attack: 0.03, cutoff: 3200 }),
      note(1244.51, 0.27, { ring: 1.6, gain: 0.4, attack: 0.04, cutoff: 3400 }),
    ],
  },
  epiano: {
    title: 'Пианино',
    hint: 'мягкое электропианино, две ноты',
    master: 0.34,
    echo: { delay: 0.16, feedback: 0.3, send: 0.3, cutoff: 2600 },
    voices: [
      note(659.25, 0, { ring: 0.9, attack: 0.006, fm: { ratio: 1, index: 1.8 } }),
      note(987.77, 0.13, { ring: 1.3, attack: 0.006, fm: { ratio: 1, index: 1.8 } }),
    ],
  },
  bubble: {
    title: 'Пузырьки',
    hint: 'три быстрых «блюп» вверх, как «Капля»',
    master: 0.4,
    echo: { delay: 0.1, feedback: 0.25, send: 0.22, cutoff: 2800 },
    voices: [
      note(460, 0, { glideTo: 920, ring: 0.2, gain: 0.75, cutoff: 3600 }),
      note(620, 0.09, { glideTo: 1240, ring: 0.22, gain: 0.65, cutoff: 3600 }),
      note(830, 0.18, { glideTo: 1660, ring: 0.32, gain: 0.55, cutoff: 3600 }),
    ],
  },
  dawn: {
    title: 'Рассвет',
    hint: 'как «Свет», но ниже, теплее и медленнее',
    master: 0.28,
    echo: { delay: 0.23, feedback: 0.45, send: 0.42, cutoff: 2200 },
    voices: [
      note(392, 0, { ring: 1.8, gain: 0.55, attack: 0.05, cutoff: 2600, sub: 0.25 }),
      note(493.88, 0.12, { ring: 1.7, gain: 0.5, attack: 0.05, cutoff: 2800 }),
      note(587.33, 0.24, { ring: 1.8, gain: 0.5, attack: 0.05, cutoff: 3000 }),
      note(783.99, 0.36, { ring: 2, gain: 0.4, attack: 0.06, cutoff: 3200 }),
    ],
  },
  keys: {
    title: 'Клавиши',
    hint: 'как «Пианино», но ниже и теплее, три ноты',
    master: 0.34,
    echo: { delay: 0.18, feedback: 0.32, send: 0.3, cutoff: 2300 },
    voices: [
      note(440, 0, { ring: 1, attack: 0.008, fm: { ratio: 1, index: 1.4 } }),
      note(554.37, 0.12, { ring: 1, attack: 0.008, fm: { ratio: 1, index: 1.4 } }),
      note(659.25, 0.24, { ring: 1.5, attack: 0.008, fm: { ratio: 1, index: 1.4 } }),
    ],
  },
  crystal: {
    title: 'Кристалл',
    hint: 'как «Пианино», но ярче и выше, две чистые ноты',
    master: 0.3,
    echo: { delay: 0.15, feedback: 0.3, send: 0.32, cutoff: 3600 },
    voices: [
      note(1174.66, 0, { ring: 0.8, attack: 0.004, cutoff: 5000, fm: { ratio: 3, index: 1.2 } }),
      note(1760, 0.11, { ring: 1.4, attack: 0.004, cutoff: 5000, fm: { ratio: 3, index: 1.2 } }),
    ],
  },
};

/** Почти ноль для exponentialRamp (до нуля её довести нельзя). */
export const SILENCE = 0.0001;
/** Запас после последней ноты на эхо, секунды, и миллисекунд в секунде для таймера. */
export const TAIL_S = 1.6;
export const MS_PER_S = 1000;
/** Когда начинается звук после команды, секунды: время подготовить цепочку. */
export const LEAD_S = 0.02;
/** За какую долю ноты высота «капли» доходит до верхней, и на сколько ниже тихая подложка. */
export const GLIDE_PART = 0.35;
export const SUB_RATIO = 0.5;
/** За какую долю ноты спадает сила FM-модуляции. */
export const FM_DECAY_PART = 0.25;
/** Сколько ждём, пока браузер разрешит звук, прежде чем попросить человека, мс. */
export const PROBE_MS = 600;
/** Если человек нажал «Не сейчас», в этой вкладке больше не спрашиваем. */
export const PROMPT_SKIP_KEY = 'tamam_sound_prompt_skip';
