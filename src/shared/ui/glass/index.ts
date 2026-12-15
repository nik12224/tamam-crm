// Движок стекла (WebGL + html2canvas) весит ~200 КБ: грузим его отдельным файлом, после первого кадра.
type Engine = typeof import('./liquidGlass');
let engine: Promise<Engine> | null = null;

export const loadGlass = (): Promise<Engine> => (engine ??= import('./liquidGlass'));

/** Обновить снимок под стеклом (если стекло уже есть на экране). */
export function requestGlassSnapshot(): void {
  void engine?.then((m) => m.requestGlassSnapshot());
}
/** Смена темы: снимок пересобирается сразу. */
export function resetGlassSnapshot(): void {
  void engine?.then((m) => m.resetGlassSnapshot());
}

export { useGlass } from './useGlass';
export type { GlassOptions } from './liquidGlass';
