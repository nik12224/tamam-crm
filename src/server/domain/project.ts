/** Общие части дороги: у каждого проекта этапы свои, а части одни на всех. */
export const PHASES = ['prep', 'work', 'launch', 'support'] as const;
export type TPhase = (typeof PHASES)[number];

export const PHASE_LABELS: Record<TPhase, string> = {
  prep: 'Подготовка',
  work: 'Делаю',
  launch: 'Запуск',
  support: 'Поддержка',
};

/** Кто делает задачу: я или клиент (тогда мы её ждём). */
export const TASK_SIDES = ['me', 'client'] as const;
export type TTaskSide = (typeof TASK_SIDES)[number];

/** Как клиент платит: половина сразу и половина до запуска или всё сразу. */
export const PAY_PLANS = ['half', 'full'] as const;
export type TPayPlan = (typeof PAY_PLANS)[number];

export interface IProjectStage {
  id: string;
  pos: number;
  title: string;
  phase: TPhase;
  /** «Готово, когда …». */
  goal: string;
  /** Когда этап стал текущим, мс. */
  startedAt: number | null;
  doneAt: number | null;
}

export interface ITask {
  id: string;
  /** null: задача сама по себе, без проекта. */
  projectId: string | null;
  stageId: string | null;
  title: string;
  who: TTaskSide;
  /** Срок ГГГГ-ММ-ДД или пусто. */
  due: string;
  doneAt: number | null;
  pos: number;
  created: number;
}

export interface IPayment {
  id: string;
  projectId: string;
  /** Этап, который эта оплата закрывает. */
  stageId: string | null;
  title: string;
  /** Рубли, целое число. */
  amount: number;
  paidAt: number | null;
  pos: number;
}

/** Поля самого проекта, без этапов, задач и денег. */
export interface IProjectCard {
  id: string;
  leadId: string | null;
  name: string;
  /** Как зовут клиента: «ждём Аюба» пишем именем, без склонения. */
  client: string;
  /** Что делаем: «Бот в WhatsApp». */
  what: string;
  due: string;
  note: string;
  created: number;
  updated: number;
}

export interface IProject extends IProjectCard {
  stages: IProjectStage[];
  tasks: ITask[];
  payments: IPayment[];
}

export interface IProjectHistoryItem {
  id: number;
  at: string;
  text: string;
}

/** Текущий этап: первый незакрытый. null: все этапы пройдены, проект закончен. */
export const currentStage = (p: Pick<IProject, 'stages'>): IProjectStage | null =>
  p.stages.find((s) => s.doneAt === null) ?? null;
