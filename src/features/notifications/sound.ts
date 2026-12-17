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

/** Разрешает ли браузер звук прямо сейчас. Если ответа нет за PROBE_MS, считаем, что нет: звук ждёт нажатия. */
export async function probeSound(): Promise<boolean> {
  const c = audio();
  if (!c) return true; // звука в браузере нет вообще: просить нечего
  const running = () => c.state === 'running';
  if (running()) return true;
  await Promise.race([
    c.resume().catch(() => undefined),
    new Promise((done) => window.setTimeout(done, PROBE_MS)),
  ]);
  return running();
}

/** Включает звук по нажатию человека. Возвращает true, если получилось. */
export async function enableSound(): Promise<boolean> {
  const c = audio();
  if (!c) return false;
  await c.resume().catch(() => undefined);
  return c.state === 'running';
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
  void c.resume().then(() => {
    if (c.state !== 'running') return;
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

/** Браузер включает звук только после первого нажатия: «будим» его при первом касании страницы. */
export function unlockSoundOnFirstTouch(): () => void {
  const wake = () => {
    void audio()?.resume();
    off();
  };
  const events = ['pointerdown', 'keydown'] as const;
  const off = () => events.forEach((e) => removeEventListener(e, wake));
  events.forEach((e) => addEventListener(e, wake, { once: true }));
  return off;
}
