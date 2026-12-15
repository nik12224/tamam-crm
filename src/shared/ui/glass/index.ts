// Движок стекла (WebGL + html2canvas) весит ~200 КБ: грузим его отдельным файлом, после первого кадра.
type TEngine = typeof import('./liquidGlass');
let engine: Promise<TEngine> | null = null;

export const loadGlass = (): Promise<TEngine> => (engine ??= import('./liquidGlass'));

/** Обновить снимок под стеклом (если стекло уже есть на экране). */
export function requestGlassSnapshot(): void {
  void engine?.then((m) => m.requestGlassSnapshot());
}
/** Перерисовать стекло на текущем месте (панель во время анимации выезда). */
export function rerenderGlass(): void {
  void engine?.then((m) => m.rerenderGlass());
}
/** Смена темы: снимок пересобирается сразу. */
export function resetGlassSnapshot(): void {
  void engine?.then((m) => m.resetGlassSnapshot());
}

export { useGlass } from './useGlass';
export type { IGlassOptions } from './liquidGlass';
