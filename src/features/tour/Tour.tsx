import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useLocation, useNavigate } from 'react-router';
import { MOBILE_MAX_WIDTH } from '../../shared/config/ui';
import { useMediaQuery } from '../../shared/lib/useMediaQuery';
import Button from '../../shared/ui/Button';
import { useSaveSettings } from '../settings/queries';
import { TOUR_STEPS } from './steps';
import { setTourRunning, useTourRunning } from './store';
import s from './Tour.module.scss';

const PAD = 6;
const MEASURE_MS = 250;
const GAP = 12;
const CARD_W = 340;
const CARD_H = 240;
const EDGE = 12;
/** Цель считается найденной, если видна хотя бы частично и имеет размер. */
const visible = (el: Element): boolean => {
  const r = el.getBoundingClientRect();
  return r.width > 0 && r.height > 0 && r.bottom > 0 && r.top < innerHeight;
};
const findTarget = (name: string): HTMLElement | null =>
  [...document.querySelectorAll<HTMLElement>(`[data-tour="${name}"]`)].find(visible) ?? null;

interface IBox {
  top: number;
  left: number;
  width: number;
  height: number;
}

/** Экскурсия: всё затемнено, кроме нужного места, рядом подсказка с «Далее», «Назад» и «Пропустить». */
export default function Tour() {
  const running = useTourRunning();
  return running ? createPortal(<TourBody />, document.body) : null;
}

function TourBody() {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const save = useSaveSettings();
  const phone = useMediaQuery(`(max-width: ${MOBILE_MAX_WIDTH}px)`);
  const [i, setI] = useState(0);
  const [box, setBox] = useState<IBox | null>(null);
  const card = useRef<HTMLDivElement>(null);
  const step = TOUR_STEPS[i]!;
  const last = i === TOUR_STEPS.length - 1;

  const close = useCallback(
    (to?: string) => {
      setTourRunning(false);
      save.mutate({ profile: { tour: true } });
      if (to) navigate(to);
    },
    [navigate, save],
  );

  // нужный экран
  useEffect(() => {
    if (pathname !== step.route) navigate(step.route);
  }, [pathname, step.route, navigate]);

  // следим за целью: она может появиться позже (данные грузятся), сдвинуться при прокрутке
  useEffect(() => {
    let scrolled = false;
    const measure = () => {
      const el = findTarget(step.target);
      if (!el) return setBox(null);
      let r = el.getBoundingClientRect();
      // прокручиваем, только если цель не помещается на экране: меню слева и так на месте
      if (!scrolled && (r.top < EDGE || r.bottom > innerHeight - EDGE)) {
        scrolled = true;
        el.scrollIntoView({ block: 'center', behavior: 'instant' as ScrollBehavior });
        r = el.getBoundingClientRect();
      }
      const next = {
        top: r.top - PAD,
        left: r.left - PAD,
        width: r.width + PAD * 2,
        height: r.height + PAD * 2,
      };
      // без изменений не перерисовываем: замер идёт раз в четверть секунды
      setBox((p) =>
        p &&
        p.top === next.top &&
        p.left === next.left &&
        p.width === next.width &&
        p.height === next.height
          ? p
          : next,
      );
    };
    measure();
    const id = setInterval(measure, MEASURE_MS);
    addEventListener('resize', measure);
    addEventListener('scroll', measure, true);
    return () => {
      clearInterval(id);
      removeEventListener('resize', measure);
      removeEventListener('scroll', measure, true);
    };
  }, [step.target]);

  useEffect(() => {
    card.current?.querySelector<HTMLElement>('[data-next]')?.focus();
  }, [i]);

  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      // страница под затемнением недоступна: Tab ходит только по кнопкам подсказки
      if (e.key === 'Tab') {
        const items = [...(card.current?.querySelectorAll<HTMLElement>('button') ?? [])];
        if (items.length === 0) return;
        const first = items[0]!;
        const lastBtn = items[items.length - 1]!;
        const active = document.activeElement;
        if (!card.current?.contains(active)) {
          e.preventDefault();
          first.focus();
        } else if (e.shiftKey && active === first) {
          e.preventDefault();
          lastBtn.focus();
        } else if (!e.shiftKey && active === lastBtn) {
          e.preventDefault();
          first.focus();
        }
        return;
      }
      // Enter и пробел на странице под затемнением не должны ничего нажимать
      if ((e.key === 'Enter' || e.key === ' ') && !card.current?.contains(document.activeElement)) {
        e.preventDefault();
        return;
      }
      if (e.key === 'Escape') close();
      else if (e.key === 'ArrowRight') setI((n) => Math.min(n + 1, TOUR_STEPS.length - 1));
      else if (e.key === 'ArrowLeft') setI((n) => Math.max(n - 1, 0));
    };
    addEventListener('keydown', on);
    return () => removeEventListener('keydown', on);
  }, [close]);

  // где стоит подсказка
  const below = box ? box.top + box.height / 2 < innerHeight / 2 : true;
  // цель у левого края (меню): подсказка справа от неё, чтобы не закрывать соседние пункты
  const aside =
    !!box && !phone && box.left < CARD_W / 2 && box.left + box.width + GAP + CARD_W < innerWidth;
  const cardStyle = !box
    ? undefined
    : phone
      ? below
        ? { top: Math.min(box.top + box.height + GAP, innerHeight - CARD_H - EDGE) }
        : { bottom: Math.max(innerHeight - box.top + GAP, EDGE) }
      : aside
        ? {
            left: box.left + box.width + GAP,
            top: Math.max(EDGE, Math.min(box.top, innerHeight - CARD_H - EDGE)),
          }
        : {
            left: Math.min(Math.max(box.left, EDGE), innerWidth - CARD_W - EDGE),
            ...(below
              ? { top: box.top + box.height + GAP }
              : { bottom: innerHeight - box.top + GAP }),
          };

  return (
    <div className={s.Tour__root}>
      <div className={s.Tour__blocker} />
      {box ? (
        <div
          className={s.Tour__hole}
          style={{ top: box.top, left: box.left, width: box.width, height: box.height }}
        />
      ) : (
        <div className={s.Tour__dim} />
      )}
      <div
        ref={card}
        className={s.Tour__card}
        data-center={!box || undefined}
        data-phone={phone || undefined}
        style={cardStyle}
        role="dialog"
        aria-modal="true"
        aria-labelledby="tour-title"
      >
        <span className={s.Tour__count}>
          Шаг {i + 1} из {TOUR_STEPS.length}
        </span>
        <h2 id="tour-title" className={s.Tour__title}>
          {step.title}
        </h2>
        <p className={s.Tour__text}>{box ? step.text : (step.fallback ?? step.text)}</p>
        <div className={s.Tour__actions}>
          {i > 0 && (
            <Button size="sm" onClick={() => setI(i - 1)}>
              Назад
            </Button>
          )}
          {last ? (
            <>
              <Button size="sm" onClick={() => close()}>
                Закрыть
              </Button>
              <Button
                data-next
                size="sm"
                variant="primary"
                onClick={() => close('/ai')}
                loading={save.isPending}
              >
                Открыть «Нейросети»
              </Button>
            </>
          ) : (
            <>
              <button type="button" className={s.Tour__skip} onClick={() => close()}>
                Пропустить
              </button>
              <Button data-next size="sm" variant="primary" onClick={() => setI(i + 1)}>
                Далее
              </Button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
