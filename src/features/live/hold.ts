/**
 * Пауза живого обновления: пока человек тащит карточку на «Воронке», свежие данные с сервера ждут,
 * чтобы карточки не прыгали под пальцем. Пауз может быть несколько, обновление идёт после последней.
 */
type TListener = () => void;

let holds = 0;
const listeners = new Set<TListener>();

export const isLiveHeld = (): boolean => holds > 0;

/** Ставит паузу и возвращает функцию, которая её снимает (повторный вызов ничего не делает). */
export function holdLive(): () => void {
  holds += 1;
  let released = false;
  return () => {
    if (released) return;
    released = true;
    holds -= 1;
    if (holds === 0) listeners.forEach((f) => f());
  };
}

/** Подписка на момент, когда снята последняя пауза. */
export function onLiveReleased(f: TListener): () => void {
  listeners.add(f);
  return () => {
    listeners.delete(f);
  };
}
