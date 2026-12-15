/**
 * Liquid Glass для CRM на библиотеке liquid-glass-js (vendor/container.js, MIT).
 * Библиотека рисует стекло через WebGL поверх снимка страницы (html2canvas).
 * Здесь: стекло внутри существующего элемента, один общий снимок на все панели,
 * новый снимок только когда содержимое под стеклом правда поменялось.
 */
import html2canvas from 'html2canvas';
import Container from './vendor/container.js';

export interface IGlassOptions {
  type?: 'rounded' | 'pill' | 'circle';
  radius?: number;
  /** Размытие под стеклом. */
  blur?: number;
  /** Сила изгиба у края (линза). */
  edge?: number;
  rim?: number;
}

declare global {
  // Расширение глобального типа браузера: имя Window задано стандартом, префикс I не нужен
  // eslint-disable-next-line @typescript-eslint/naming-convention
  interface Window {
    glassControls?: Record<string, number>;
  }
}

window.glassControls = {
  edgeIntensity: 0.02,
  rimIntensity: 0.08,
  baseIntensity: 0.01,
  edgeDistance: 0.15,
  rimDistance: 0.8,
  baseDistance: 0.1,
  cornerBoost: 0.025,
  rippleEffect: 0.08,
  blurRadius: 1.5,
};

export const isDarkTheme = (): boolean => {
  const t = document.documentElement.dataset.theme;
  return t === 'dark' || (!t && matchMedia('(prefers-color-scheme: dark)').matches);
};

let pendingEl: HTMLElement | null = null;
let pendingOpt: IGlassOptions = {};

class TamamGlass extends Container {
  // declare: поля заполняет createElement, который библиотека зовёт из своего конструктора,
  // обычные поля класса затёрли бы эти значения после super()
  declare dead: boolean | undefined;
  declare blur: number;
  declare edge: number | undefined;
  declare rim: number | undefined;
  declare ro: ResizeObserver | undefined;
  declare onScroll: (() => void) | undefined;

  constructor(el: HTMLElement, o: IGlassOptions) {
    pendingEl = el;
    pendingOpt = o;
    super({
      type: o.type ?? 'rounded',
      borderRadius: o.radius ?? 24,
      tintOpacity: isDarkTheme() ? 0 : 0.03,
    });
  }

  /** Вместо нового div библиотека рисует стекло внутри уже существующего элемента. */
  override createElement(): void {
    const o = pendingOpt;
    this.blur = o.blur ?? 1.5;
    this.edge = o.edge;
    this.rim = o.rim;
    this.element = pendingEl as HTMLElement;
    this.element.classList.add('lg-host');
    this.canvas = document.createElement('canvas');
    this.canvas.className = 'lg-canvas';
    Object.assign(this.canvas.style, {
      position: 'absolute',
      inset: '0',
      width: '100%',
      height: '100%',
      borderRadius: 'inherit',
      zIndex: '-2',
    });
    this.element.prepend(this.canvas);
    // библиотека меряет элемент один раз: следим за размером, чтобы стекло совпадало с панелью
    this.ro = new ResizeObserver(() => {
      if (!this.dead) this.updateSizeFromDOM();
    });
    this.ro.observe(this.element);
  }

  override updateSizeFromDOM(): void {
    super.updateSizeFromDOM();
    requestAnimationFrame(() => {
      if (!this.dead && this.render) this.render();
    });
  }

  /** Снимок делает общий менеджер ниже. */
  override capturePageSnapshot(): void {
    Container.isCapturing = false;
  }

  override initWebGL(): void {
    if (!this.dead && Container.pageSnapshot && this.gl) {
      this.setupShader(Container.pageSnapshot);
      this.webglInitialized = true;
    }
  }

  override setupShader(img: HTMLCanvasElement): void {
    if (this.dead) return;
    super.setupShader(img);
    const g = this.gl_refs;
    if (!g.gl) return;
    if (g.blurRadiusLoc) g.gl.uniform1f(g.blurRadiusLoc, this.blur);
    if (this.edge && g.edgeIntensityLoc) g.gl.uniform1f(g.edgeIntensityLoc, this.edge);
    if (this.rim && g.rimIntensityLoc) g.gl.uniform1f(g.rimIntensityLoc, this.rim);
    this.render();
    this.canvas.classList.add('on');
  }

  override startRenderLoop(): void {
    this.render = () => {
      const g = this.gl_refs;
      if (!g.gl || !g.scrollYLoc || !g.containerPositionLoc) return;
      g.gl.clear(g.gl.COLOR_BUFFER_BIT);
      g.gl.uniform1f(g.scrollYLoc, window.scrollY);
      const pos = this.getPosition();
      g.gl.uniform2f(g.containerPositionLoc, pos.x, pos.y);
      g.gl.drawArrays(g.gl.TRIANGLES, 0, 6);
    };
    this.onScroll = () => this.render();
    addEventListener('scroll', this.onScroll, { passive: true });
    this.render();
  }

  retexture(src: HTMLCanvasElement): void {
    const g = this.gl_refs;
    if (!g.gl || !g.texture) return this.initWebGL();
    g.gl.bindTexture(g.gl.TEXTURE_2D, g.texture);
    g.gl.texImage2D(g.gl.TEXTURE_2D, 0, g.gl.RGBA, g.gl.RGBA, g.gl.UNSIGNED_BYTE, src);
    if (g.textureSizeLoc) g.gl.uniform2f(g.textureSizeLoc, src.width, src.height);
    this.render();
    this.canvas.classList.add('on');
  }

  dispose(): void {
    this.dead = true;
    if (this.onScroll) removeEventListener('scroll', this.onScroll);
    this.ro?.disconnect();
    this.gl_refs = {};
    this.gl?.getExtension('WEBGL_lose_context')?.loseContext();
    this.canvas.remove();
    this.element.classList.remove('lg-host');
    const list = Container.instances;
    const i = list.indexOf(this);
    if (i >= 0) list.splice(i, 1);
  }
}

/* ---------- общий снимок страницы ---------- */

// html2canvas 1.4 не знает цвета color(srgb ...), в них браузер превращает color-mix: в копии страницы переводим их в rgba
const COLOR_PROPS = [
  'color',
  'background-color',
  'background-image',
  'border-top-color',
  'border-right-color',
  'border-bottom-color',
  'border-left-color',
  'outline-color',
  'box-shadow',
  'fill',
  'stroke',
];
const toRgba = (v: string): string =>
  v.replace(
    /color\(srgb ([\d.e-]+) ([\d.e-]+) ([\d.e-]+)(?: \/ ([\d.e-]+))?\)/g,
    (_m, r: string, g: string, b: string, a?: string) =>
      `rgba(${Math.round(+r * 255)}, ${Math.round(+g * 255)}, ${Math.round(+b * 255)}, ${a === undefined ? 1 : +a})`,
  );
function fixColors(doc: Document): void {
  const win = doc.defaultView;
  if (!win) return;
  doc.querySelectorAll<HTMLElement>('body *').forEach((el) => {
    const cs = win.getComputedStyle(el);
    for (const p of COLOR_PROPS) {
      const v = cs.getPropertyValue(p);
      if (v.includes('color(')) el.style.setProperty(p, toRgba(v), 'important');
    }
  });
}

const live = new Set<TamamGlass>();
let snapKey = '';
let busy = false;
let timer = 0;

const hash = (t: string): number => {
  let h = 0;
  for (let i = 0; i < t.length; i++) h = (h * 31 + t.charCodeAt(i)) | 0;
  return h;
};
const pageKey = (): string =>
  [
    isDarkTheme(),
    innerWidth,
    document.documentElement.scrollHeight,
    hash(document.querySelector('[data-glass-content]')?.innerHTML ?? ''),
  ].join('|');

/** Попросить новый снимок. Дешёвый вызов: если под стеклом ничего не поменялось, снимка не будет. */
export function requestGlassSnapshot(): void {
  clearTimeout(timer);
  timer = window.setTimeout(
    () => {
      const key = pageKey();
      if (busy || !live.size || key === snapKey) return;
      busy = true;
      const x = scrollX;
      const y = scrollY;
      html2canvas(document.body, {
        scale: 1,
        useCORS: true,
        logging: false,
        backgroundColor: getComputedStyle(document.body).backgroundColor,
        // само стекло и всплывающее в снимок не попадают
        ignoreElements: (el) => el.matches?.('[data-glass-skip], canvas.lg-canvas') ?? false,
        onclone: (doc) => {
          doc
            .querySelectorAll<HTMLElement>('[data-glass-hide]')
            .forEach((el) => (el.style.visibility = 'hidden'));
          fixColors(doc);
        },
      })
        .then((snap) => {
          Container.pageSnapshot = snap;
          snapKey = key;
          live.forEach((g) => (g.webglInitialized ? g.retexture(snap) : g.initWebGL()));
        })
        .catch((err: unknown) => console.error('liquid glass:', err))
        .finally(() => {
          busy = false;
          if (scrollX !== x || scrollY !== y) scrollTo(x, y);
          if (pageKey() !== snapKey) requestGlassSnapshot();
        });
    },
    Container.pageSnapshot ? 350 : 0,
  );
}

/** Перерисовать стекло без нового снимка: панель выехала или сдвинулась. */
export function rerenderGlass(): void {
  live.forEach((g) => g.render?.());
}

/** Сбросить снимок (смена темы): следующий запрос сделает новый сразу. */
export function resetGlassSnapshot(): void {
  snapKey = '';
  // пока делается новый снимок, старый (в прежней теме) прячем: видно обычное размытие
  live.forEach((g) => g.canvas.classList.remove('on'));
  requestGlassSnapshot();
}

export const glassSupported = (): boolean =>
  typeof window !== 'undefined' &&
  !matchMedia('(prefers-reduced-transparency: reduce)').matches &&
  !!document.createElement('canvas').getContext('webgl');

/** Включить стекло на элементе. Возвращает функцию, которая его снимает. */
export function attachGlass(el: HTMLElement, o: IGlassOptions = {}): () => void {
  if (!glassSupported()) return () => {};
  const g = new TamamGlass(el, o);
  live.add(g);
  if (Container.pageSnapshot) g.initWebGL();
  requestGlassSnapshot();
  return () => {
    live.delete(g);
    g.dispose();
  };
}
