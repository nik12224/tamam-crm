import type { TPhase, TTaskSide } from './project';

export const PROJECT_TEMPLATES = ['bot', 'site', 'custom'] as const;
export type TProjectTemplate = (typeof PROJECT_TEMPLATES)[number];

export interface ITemplateStage {
  title: string;
  phase: TPhase;
  goal: string;
  tasks: readonly (readonly [TTaskSide, string])[];
  /** Здесь клиент платит: первая часть или остаток до запуска. */
  pay?: 'first' | 'rest';
}

/**
 * Заготовки этапов. Проект получает свою копию и дальше живёт сам: правка заготовки
 * старые проекты не меняет. Названия общие, без данных клиентов: репозиторий публичный.
 */
export const TEMPLATE_STAGES: Record<TProjectTemplate, readonly ITemplateStage[]> = {
  bot: [
    {
      title: 'Договориться',
      phase: 'prep',
      goal: 'клиент согласен с ценой и условиями',
      tasks: [
        ['me', 'Отправить условия и цену'],
        ['client', 'Ответить на вопросы'],
      ],
    },
    {
      title: 'Предоплата',
      phase: 'prep',
      goal: 'пришли деньги и материалы',
      pay: 'first',
      tasks: [
        ['me', 'Отправить реквизиты'],
        ['client', 'Цены, расписание, адрес'],
        ['client', 'Частые вопросы с ответами'],
      ],
    },
    {
      title: 'ТЗ',
      phase: 'prep',
      goal: 'ТЗ утверждено',
      tasks: [['me', 'Собрать ТЗ на бота']],
    },
    {
      title: 'Бот в тестовом чате',
      phase: 'work',
      goal: 'клиент сказал, что бот отвечает правильно',
      tasks: [
        ['me', 'Собрать бота'],
        ['me', 'Проверить ответы на сложных вопросах'],
        ['client', 'Проверить бота и прислать правки'],
      ],
    },
    {
      title: 'Страница с анкетой',
      phase: 'work',
      goal: 'страница открывается, анкета доходит',
      tasks: [
        ['client', 'Купить домен'],
        ['me', 'Сделать страницу'],
        ['me', 'Отправить пробную анкету'],
      ],
    },
    {
      title: 'Аккаунт клиента',
      phase: 'work',
      goal: 'бот отвечает в аккаунте клиента',
      tasks: [
        ['client', 'Завести аккаунт и оплатить тариф'],
        ['me', 'Перенести бота'],
      ],
    },
    {
      title: 'Проба на запасном номере',
      phase: 'launch',
      goal: 'бот работает в настоящем мессенджере',
      tasks: [
        ['me', 'Подключить запасной номер'],
        ['me', 'Проверить, что бот молчит, когда отвечает человек'],
      ],
    },
    {
      title: 'Основной номер',
      phase: 'launch',
      goal: 'номер подключён, бот ещё выключен',
      tasks: [
        ['client', 'Сделать копию чатов'],
        ['me', 'Подключить основной номер'],
      ],
    },
    {
      title: 'Оплата и запуск',
      phase: 'launch',
      goal: 'остаток пришёл, бот включён',
      pay: 'rest',
      tasks: [['me', 'Включить бота']],
    },
    {
      title: 'После запуска',
      phase: 'support',
      goal: 'правки закончены, отзыв получен',
      tasks: [
        ['me', 'Прочитать диалоги за первые дни'],
        ['me', 'Попросить отзыв и рекомендацию'],
      ],
    },
  ],
  site: [
    {
      title: 'Договориться',
      phase: 'prep',
      goal: 'клиент согласен с ценой и условиями',
      tasks: [['me', 'Отправить условия и цену']],
    },
    {
      title: 'Предоплата',
      phase: 'prep',
      goal: 'пришли деньги и материалы',
      pay: 'first',
      tasks: [
        ['me', 'Отправить реквизиты'],
        ['client', 'Тексты, цены, контакты'],
        ['client', 'Фото и логотип'],
      ],
    },
    {
      title: 'Дизайн',
      phase: 'work',
      goal: 'клиент утвердил дизайн',
      tasks: [
        ['me', 'Показать дизайн'],
        ['client', 'Утвердить дизайн'],
      ],
    },
    {
      title: 'Вёрстка',
      phase: 'work',
      goal: 'сайт собран и проверен на телефоне',
      tasks: [['me', 'Собрать сайт']],
    },
    {
      title: 'Правки',
      phase: 'launch',
      goal: 'правок больше нет',
      tasks: [
        ['client', 'Прислать правки одним списком'],
        ['me', 'Внести правки'],
      ],
    },
    {
      title: 'Оплата и запуск',
      phase: 'launch',
      goal: 'остаток пришёл, сайт на домене клиента',
      pay: 'rest',
      tasks: [
        ['client', 'Купить домен'],
        ['me', 'Выложить сайт'],
      ],
    },
    {
      title: 'Поддержка',
      phase: 'support',
      goal: 'срок поддержки закончился',
      tasks: [['me', 'Попросить отзыв и рекомендацию']],
    },
  ],
  custom: [
    { title: 'Договориться', phase: 'prep', goal: '', tasks: [] },
    { title: 'Предоплата', phase: 'prep', goal: 'пришли деньги', pay: 'first', tasks: [] },
    { title: 'Работа', phase: 'work', goal: '', tasks: [] },
    { title: 'Сдача', phase: 'launch', goal: 'остаток пришёл', pay: 'rest', tasks: [] },
    { title: 'Поддержка', phase: 'support', goal: '', tasks: [] },
  ],
};
