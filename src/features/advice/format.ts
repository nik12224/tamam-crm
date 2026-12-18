/** Разбор ответа совета на части для показа: заголовки, пункты и обычные строки. */
export type TAdviceLine =
  | { kind: 'head'; text: string; rest: string }
  | { kind: 'item'; text: string }
  | { kind: 'text'; text: string };

const HEADS = ['Ситуация', 'Вероятная боль', 'Что делать дальше', 'На что обратить внимание'];
const HEAD_RE = new RegExp(`^(${HEADS.join('|')}):\\s*(.*)$`, 'i');

export function parseAdvice(text: string): TAdviceLine[] {
  return text
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
    .map((l): TAdviceLine => {
      const head = HEAD_RE.exec(l);
      if (head) return { kind: 'head', text: head[1]!, rest: head[2] ?? '' };
      const item = /^[-•]\s+(.*)$/.exec(l);
      if (item) return { kind: 'item', text: item[1]! };
      return { kind: 'text', text: l };
    });
}
