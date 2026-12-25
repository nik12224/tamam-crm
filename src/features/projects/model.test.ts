import { describe, expect, it } from 'vitest';
import type { IProject } from '../../server/domain/project';
import { createProject, finishStage, patchPayment } from '../../server/services/projectService';
import {
  byUrgency,
  currentStage,
  dueLabel,
  dueTasks,
  moneyOf,
  myTasks,
  reachedStages,
  payState,
  roadStops,
  taskBuckets,
  turnOf,
  unfinished,
  waitingFor,
} from './model';

const NOW = new Date(2026, 11, 25, 14, 0);
const DAY = 86_400_000;
const TODAY = '2026-12-25';
let n = 0;
const id = () => `m${++n}`;
const make = (over: Record<string, unknown> = {}, at = NOW.getTime()): IProject =>
  createProject(
    { name: 'Зерно', client: 'Али', template: 'bot', total: 25_000, startAt: 1, ...over },
    null,
    at,
    id,
  ).project;
/** Закрыть все дела текущего этапа с этой стороны. */
const close = (p: IProject, who: 'me' | 'client'): IProject => ({
  ...p,
  tasks: p.tasks.map((t) => (t.who === who ? { ...t, doneAt: NOW.getTime() } : t)),
});
const due = (p: IProject, date: string): IProject => {
  const first = myTasks(p, TODAY)[0]!;
  return { ...p, tasks: p.tasks.map((t) => (t.id === first.id ? { ...t, due: date } : t)) };
};

describe('чей ход', () => {
  it('ждём клиента, дни считаются с начала этапа', () => {
    expect(turnOf(make({}, NOW.getTime() - 2 * DAY), NOW)).toEqual({
      text: 'Али: ждём 2 дн',
      tone: 'amber',
    });
    expect(turnOf(make({ client: '' }), NOW).text).toBe('ждём');
  });
  it('моё дело на сегодня или просроченное важнее ожидания', () => {
    expect(turnOf(due(make(), '2026-12-24'), NOW)).toEqual({ text: 'мой ход, вчера', tone: 'red' });
    expect(turnOf(due(make(), TODAY), NOW).tone).toBe('teal');
    expect(turnOf(due(make(), '2026-12-30'), NOW).tone).toBe('amber');
  });
  it('долго без движения: проект стоит', () => {
    const p = make({ startAt: 2, total: 0 }, NOW.getTime() - 6 * DAY);
    expect(turnOf(p, NOW).text).toBe('мой ход, стоит 6 дн');
  });
  it('все этапы пройдены, но деньги не пришли: проект не «закончен»', () => {
    let p = close(close(make({ template: 'custom' }), 'me'), 'client');
    while (currentStage(p)) p = finishStage(p, currentStage(p)!.id, NOW.getTime())!.project;
    expect(turnOf(p, NOW).tone).toBe('amber');
    const paid = {
      ...p,
      payments: p.payments.map((x) => patchPayment(x, { paid: true }, p, 1).payment),
    };
    expect(turnOf(paid, NOW).text).toBe('закончен');
  });
});

it('горящие проекты выше тех, где ждём клиента', () => {
  const [wait, hot, today] = [make(), due(make(), '2026-12-24'), due(make(), TODAY)];
  expect(byUrgency([wait, today, hot], NOW)).toEqual([hot, today, wait]);
});

describe('чего ждём', () => {
  it('на текущем этапе видно и то, что уже пришло', () => {
    const p = make({ firstPaid: true });
    const w = waitingFor(p, NOW)!;
    expect([w.payments.length, w.tasks.length, w.open]).toEqual([1, 2, 2]);
    expect(waitingFor(close(p, 'client'), NOW)).toBeNull();
  });
  it('незакрытое с прошлого этапа не теряется', () => {
    const p = make();
    const next = finishStage(p, currentStage(p)!.id, NOW.getTime())!.project;
    expect(waitingFor(next, NOW)!.payments.map((x) => x.title)).toEqual(['Предоплата']);
    expect(myTasks(next, TODAY).map((t) => t.title)).toEqual([
      'Отправить реквизиты',
      'Собрать ТЗ на бота',
    ]);
  });
  it('просьбу, добавленную позже, ждём с её дня', () => {
    const p = close(make({ total: 0 }, NOW.getTime() - 5 * DAY), 'client');
    const added = { ...p.tasks[0]!, id: 'x', who: 'client' as const, doneAt: null };
    const stageId = currentStage(p)!.id;
    p.tasks.push({ ...added, stageId, created: NOW.getTime() - DAY });
    expect(waitingFor(p, NOW)!.days).toBe(1);
  });
});

describe('деньги и дорога', () => {
  it('получено и осталось', () => {
    expect(moneyOf([make({ firstPaid: true }), make()])).toEqual({
      total: 50_000,
      got: 12_500,
      left: 37_500,
    });
  });
  it('оплата текущего этапа ждёт, будущая впереди', () => {
    const p = make();
    expect(p.payments.map((x) => payState(x, reachedStages(p)))).toEqual(['wait', 'ahead']);
  });
  it('остановки идут только вперёд, даже если части перепутаны', () => {
    const p = make();
    p.stages[8]!.phase = 'prep';
    for (const layout of ['even', 'phases'] as const) {
      const at = roadStops(p, layout).map((x) => x.at);
      expect(at).toEqual([...at].sort((a, b) => a - b));
      expect(Math.max(...at)).toBeLessThanOrEqual(100);
      expect(new Set(at).size).toBe(at.length);
    }
    expect(roadStops(p, 'even').map((x) => x.state)[1]).toBe('now');
  });
  it('перед «Этап готов» видно, что не закрыто', () => {
    const p = make();
    expect(unfinished(p, currentStage(p)!)).toHaveLength(4);
  });
});

describe('списки дел', () => {
  it('сейчас: без срока и просроченные, потом: с датой впереди', () => {
    const p = due(make(), '2026-12-30');
    const loose = { ...p.tasks[0]!, projectId: null, stageId: null, doneAt: null, due: TODAY };
    const b = taskBuckets([p], [loose], TODAY);
    expect(b.now.map((r) => r.project)).toEqual([null]);
    expect(b.later).toHaveLength(1);
    expect(dueTasks([make()], [loose], TODAY)).toHaveLength(1);
  });
  it('дело будущего этапа со сроком на сегодня видно, без срока нет', () => {
    const p = make();
    const future = p.tasks.find((t) => t.title === 'Собрать бота')!;
    expect(myTasks(p, TODAY)).not.toContain(future);
    future.due = TODAY;
    expect(myTasks(p, TODAY)[0]).toBe(future);
  });
  it('подпись срока', () => {
    const text = (d: string) => dueLabel(d, TODAY)?.text;
    expect(['2026-12-20', '2026-12-24', TODAY, '2026-12-26', '2027-01-03'].map(text)).toEqual([
      '5 дн назад',
      'вчера',
      'сегодня',
      'завтра',
      '3 янв',
    ]);
    expect(dueLabel('', TODAY)).toBeNull();
  });
});
