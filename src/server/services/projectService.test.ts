import { describe, expect, it } from 'vitest';
import { currentStage, type IProject } from '../domain/project';
import { TEMPLATE_STAGES } from '../domain/projectTemplates';
import {
  createProject,
  createTask,
  finishStage,
  patchPayment,
  patchTask,
  reopenStage,
  replaceStages,
  rub,
} from './projectService';

const NOW = 1_800_000_000_000;
let n = 0;
const id = () => `id${++n}`;
const make = (over: Record<string, unknown> = {}): IProject =>
  createProject({ name: 'Зерно', template: 'bot', total: 25_000, ...over }, null, NOW, id).project;
const input = (p: IProject) =>
  p.stages.map(({ id: sid, title, phase, goal }) => ({ id: sid, title, phase, goal }));

describe('новый проект', () => {
  it('берёт свою копию этапов, половина сразу и половина до запуска', () => {
    const p = make();
    expect(p.stages).toHaveLength(TEMPLATE_STAGES.bot.length);
    expect(p.payments.map((x) => [x.title, x.amount])).toEqual([
      ['Предоплата', 12_500],
      ['Остаток', 12_500],
    ]);
    expect(currentStage(p)?.title).toBe('Договориться');
    const paidAt = p.payments.map((x) => p.stages.find((s) => s.id === x.stageId)?.title);
    expect(paidAt).toEqual(['Предоплата', 'Оплата и запуск']);
  });

  it('нечётная сумма делится без потери рубля', () => {
    const sum = make({ total: 25_001 }).payments.reduce((a, x) => a + x.amount, 0);
    expect(sum).toBe(25_001);
  });

  it('вся сумма сразу: одна оплата, без суммы оплат нет', () => {
    expect(make({ payPlan: 'full' }).payments.map((x) => x.amount)).toEqual([25_000]);
    expect(make({ total: 0 }).payments).toEqual([]);
  });

  it('стартует с выбранного этапа, пройденные закрыты вместе с задачами', () => {
    const p = make({ startAt: 1, firstPaid: true });
    expect(currentStage(p)?.title).toBe('Предоплата');
    const first = p.stages[0]!.id;
    expect(p.tasks.filter((t) => t.stageId === first).every((t) => t.doneAt === NOW)).toBe(true);
    expect(p.payments[0]!.paidAt).toBe(NOW);
    expect(p.payments[1]!.paidAt).toBeNull();
  });
});

describe('этап готов', () => {
  it('открывает следующий и не закрывает задачи молча', () => {
    const p = make();
    const res = finishStage(p, p.stages[0]!.id, NOW + 1)!;
    expect(currentStage(res.project)?.title).toBe('Предоплата');
    expect(currentStage(res.project)?.startedAt).toBe(NOW + 1);
    expect(res.project.tasks.every((t) => t.doneAt === null)).toBe(true);
    expect(res.history).toEqual(['Этап готов: Договориться. Дальше: Предоплата']);
  });

  it('повторное нажатие и чужой этап ничего не меняют', () => {
    const p = make();
    const next = finishStage(p, p.stages[0]!.id, NOW)!.project;
    expect(finishStage(next, p.stages[0]!.id, NOW)).toBeNull();
    expect(finishStage(p, p.stages[3]!.id, NOW)).toBeNull();
  });

  it('последний этап заканчивает проект, вернуться можно', () => {
    let p = make({ template: 'custom' });
    for (const s of p.stages) p = finishStage(p, s.id, NOW)!.project;
    expect(currentStage(p)).toBeNull();
    const back = reopenStage(p, p.stages[2]!.id, NOW + 5)!.project;
    expect(currentStage(back)?.title).toBe('Работа');
    expect(back.stages.slice(3).every((s) => s.doneAt === null && s.startedAt === null)).toBe(true);
  });
});

describe('правка этапов', () => {
  it('убранный этап отдаёт задачи и оплаты соседнему', () => {
    const p = make();
    const gone = p.stages[1]!;
    const res = replaceStages(
      p,
      input(p).filter((s) => s.id !== gone.id),
      NOW,
      id,
    );
    expect(res.removedStages).toEqual([gone.id]);
    expect(res.project.tasks).toHaveLength(p.tasks.length);
    expect(res.project.tasks.some((t) => t.stageId === gone.id)).toBe(false);
    expect(res.project.payments.some((x) => x.stageId === gone.id)).toBe(false);
  });

  it('текущий этап остаётся текущим, даже если его передвинули', () => {
    const p = make({ startAt: 2 });
    const list = input(p);
    const cur = list.splice(2, 1)[0]!;
    list.splice(4, 0, cur);
    const res = replaceStages(p, list, NOW, id).project;
    expect(currentStage(res)?.id).toBe(cur.id);
    expect(res.stages.map((s) => s.pos)).toEqual(res.stages.map((_, i) => i));
  });

  it('текущий этап убрали: текущим становится следующий', () => {
    const p = make({ startAt: 2 });
    const res = replaceStages(
      p,
      input(p).filter((_, i) => i !== 2),
      NOW,
      id,
    ).project;
    expect(currentStage(res)?.title).toBe('Бот в тестовом чате');
  });

  it('весь список заменили новыми этапами: задачи на первом новом', () => {
    const p = make();
    const res = replaceStages(p, [{ title: 'Новый', phase: 'work', goal: '' }], NOW, id).project;
    expect(new Set(res.tasks.map((t) => t.stageId))).toEqual(new Set([res.stages[0]!.id]));
  });
});

describe('задачи и оплаты', () => {
  it('новая задача встаёт на текущий этап, без проекта она всегда моя', () => {
    const p = make({ startAt: 1 });
    expect(createTask({ title: 'Позвонить' }, p, NOW, id).stageId).toBe(p.stages[1]!.id);
    expect(createTask({ title: 'Купить', who: 'client' }, null, NOW, id)).toMatchObject({
      projectId: null,
      stageId: null,
      who: 'me',
    });
  });

  it('этап чужого проекта не принимается', () => {
    const p = make();
    expect(createTask({ title: 'x', stageId: 'чужой' }, p, NOW, id).stageId).toBe(p.stages[0]!.id);
  });

  it('закрытие задачи пишется в историю один раз', () => {
    const p = make();
    const t = p.tasks[1]!;
    const done = patchTask(t, { done: true }, p, NOW);
    expect(done.history).toEqual(['Пришло от клиента: Ответить на вопросы']);
    expect(patchTask(done.task, { done: true }, p, NOW + 9)).toEqual({
      task: done.task,
      history: [],
    });
    expect(patchTask(done.task, { done: false }, p, NOW).task.doneAt).toBeNull();
  });

  it('оплата: получено, сумма поправлена', () => {
    const p = make();
    const res = patchPayment(p.payments[0]!, { paid: true, amount: 10_000 }, p, NOW);
    expect(res.payment).toMatchObject({ amount: 10_000, paidAt: NOW });
    expect(res.history).toHaveLength(2);
  });

  it('сумма пишется с пробелами', () => {
    expect(rub(1_250_000)).toBe('1 250 000 ₽');
  });
});
