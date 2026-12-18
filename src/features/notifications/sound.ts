import {
  DEFAULT_SOUND_KIND,
  FM_DECAY_PART,
  GLIDE_PART,
  LEAD_S,
  MS_PER_S,
  PROBE_MS,
  PRESETS,
  SILENCE,
  SUB_RATIO,
  TAIL_S,
  type IVoice,
  type TSoundKind,
} from './soundConfig';

let ctx: AudioContext | null = null;

const audio = (): AudioContext | null => {
  if (ctx) return ctx;
  const Ctor =
    window.AudioContext ??
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  ctx = new Ctor();
  return ctx;
};

/** Один голос: тон (и тихая подложка ниже), мягкая атака, плавный спад и срез верхов. */
function voice(c: AudioContext, out: AudioNode, v: IVoice, t0: number): void {
  const start = t0 + v.at;
  const end = start + v.ring;
  const filter = c.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = v.cutoff;
  const env = c.createGain();
  env.gain.setValueAtTime(SILENCE, start);
  env.gain.exponentialRampToValueAtTime(v.gain, start + v.attack);
  env.gain.exponentialRampToValueAtTime(SILENCE, end);
  filter.connect(env).connect(out);
  // Тоны голоса: основной, обертоны, подложка. У каждого: частота, громкость, во сколько раз короче
  const tones: { freq: number; level: number; shorter: number; glide?: number }[] = [];
  const base = v.partials ?? [[1, 1, 1] as const];
  base.forEach(([ratio, level, shorter]) =>
    tones.push({
      freq: v.freq * ratio,
      level,
      shorter,
      ...(v.glideTo ? { glide: v.glideTo * ratio } : {}),
    }),
  );
  if (v.sub) tones.push({ freq: v.freq * SUB_RATIO, level: v.sub, shorter: 1 });
  for (const tone of tones) {
    const osc = c.createOscillator();
    const g = c.createGain();
    osc.type = v.wave;
    osc.frequency.setValueAtTime(tone.freq, start);
    if (tone.glide) {
      osc.frequency.exponentialRampToValueAtTime(tone.glide, start + v.ring * GLIDE_PART);
    }
    // обертоны гаснут быстрее основного тона
    g.gain.setValueAtTime(tone.level, start);
    g.gain.exponentialRampToValueAtTime(SILENCE, start + v.ring * tone.shorter);
    osc.connect(g).connect(filter);
    if (v.fm) fm(c, osc, v.fm, tone.freq, start, v.ring);
    osc.start(start);
    osc.stop(end);
  }
}

/** FM: модулятор качает частоту основного тона, сила быстро спадает, получается мягкий «удар клавиши». */
function fm(
  c: AudioContext,
  carrier: OscillatorNode,
  cfg: { ratio: number; index: number },
  freq: number,
  start: number,
  ringS: number,
): void {
  const mod = c.createOscillator();
  const depth = c.createGain();
  mod.frequency.value = freq * cfg.ratio;
  depth.gain.setValueAtTime(freq * cfg.index, start);
  depth.gain.exponentialRampToValueAtTime(SILENCE, start + ringS * FM_DECAY_PART);
  mod.connect(depth).connect(carrier.frequency);
  mod.start(start);
  mod.stop(start + ringS);
}

const isRunning = (c: AudioContext): boolean => c.state === 'running';

/**
 * Пробует разбудить звук. Safari без нажатия не отклоняет resume(), а оставляет его висеть:
 * ждём не дольше PROBE_MS, иначе позже, после нажатия, прозвучали бы все накопившиеся уведомления.
 */
async function wake(c: AudioContext): Promise<boolean> {
  if (isRunning(c)) return true;
  // Safari иногда выполняет resume(), но state обновляет чуть позже: верим самому обещанию
  let resumed = false;
  await Promise.race([
    c.resume().then(
      () => {
        resumed = true;
      },
      () => undefined,
    ),
    new Promise((done) => window.setTimeout(done, PROBE_MS)),
  ]);
  return resumed || isRunning(c);
}

/** Разрешает ли браузер звук прямо сейчас. Если ответа нет за PROBE_MS, считаем, что нет: звук ждёт нажатия. */
export async function probeSound(): Promise<boolean> {
  const c = audio();
  if (!c) return true; // звука в браузере нет вообще: просить нечего
  return wake(c);
}

/** Включает звук по нажатию человека. Возвращает true, если получилось. */
export async function enableSound(): Promise<boolean> {
  const c = audio();
  if (!c) return false;
  let resumed = false;
  await c.resume().then(
    () => {
      resumed = true;
    },
    () => undefined,
  );
  if (!resumed && !isRunning(c)) return false;
  prime(c);
  return true;
}

/** Сообщает, когда звук включился (например, человек нажал на страницу). */
export function onSoundRunning(cb: () => void): () => void {
  const c = audio();
  if (!c) return () => undefined;
  const check = () => c.state === 'running' && cb();
  c.addEventListener('statechange', check);
  return () => c.removeEventListener('statechange', check);
}

/** Проигрывает звук уведомления. Если браузер не разрешает звук без нажатия, молча ничего не делает. */
export function playNotifySound(kind: TSoundKind = DEFAULT_SOUND_KIND): void {
  const c = audio();
  if (!c) return;
  const p = PRESETS[kind];
  void wake(c).then((ok) => {
    if (!ok) return;
    const master = c.createGain();
    master.gain.value = p.master;
    master.connect(c.destination);
    // Эхо с обратной связью и срезом верхов: мягкое «пространство», а не металлический звон
    const echo = c.createDelay();
    echo.delayTime.value = p.echo.delay;
    const tone = c.createBiquadFilter();
    tone.type = 'lowpass';
    tone.frequency.value = p.echo.cutoff;
    const feedback = c.createGain();
    feedback.gain.value = p.echo.feedback;
    const send = c.createGain();
    send.gain.value = p.echo.send;
    echo.connect(tone).connect(feedback).connect(echo);
    tone.connect(master);
    const bus = c.createGain();
    bus.connect(master);
    bus.connect(send).connect(echo);
    const t0 = c.currentTime + LEAD_S;
    p.voices.forEach((v) => voice(c, bus, v, t0));
    const last = p.voices.reduce((m, v) => Math.max(m, v.at + v.ring), 0);
    window.setTimeout(() => master.disconnect(), (last + TAIL_S) * MS_PER_S);
  });
}

/** Тихий «щелчок» длиной в один отсчёт: старые Safari окончательно открывают звук только после настоящего старта источника. */
function prime(c: AudioContext): void {
  const src = c.createBufferSource();
  src.buffer = c.createBuffer(1, 1, c.sampleRate);
  src.connect(c.destination);
  src.start();
}

/**
 * Браузер включает звук только после нажатия. Safari (особенно на iPhone) не считает нажатием
 * pointerdown и touchstart, ему нужны click, touchend или keydown.
 */
export function unlockSoundOnFirstTouch(): () => void {
  const events = ['click', 'touchend', 'pointerup', 'keydown'] as const;
  const off = () => events.forEach((e) => removeEventListener(e, wake, true));
  // Слушаем всё время: Safari сам усыпляет звук (экран погас, вкладка была в фоне), и тогда
  // его снова надо будить настоящим нажатием.
  function wake() {
    const c = audio();
    if (!c) return off();
    if (isRunning(c)) return;
    void c.resume().then(
      () => prime(c),
      () => undefined,
    );
  }
  events.forEach((e) => addEventListener(e, wake, true));
  return off;
}
