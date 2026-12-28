/** Экраны бота: текст и кнопки. Только сборка, без базы. Всё, что пришло от людей, экранируется. */
import { TELEGRAM } from '../config/telegram';
import { resultPicks, USUAL_RESULT } from '../domain/nextAction';
import { leadStageLabel, type TLeadRecord } from '../domain/lead';
import { digestText } from '../domain/notices';
import { splitPhone } from '../domain/phone';
import { stageName, type TFunnel } from '../domain/funnel';
import type { IUserSettings } from '../domain/userSettings';
import type { TCompleteStepInput } from '../validation/lead';
import { esc, type IButton, type IScreen } from './api';
import type { ILeadDraft, IStepDraft } from './leadText';
import { appUrl } from './menu';
import { dueWords, LATE_GROUP, stepWords, waitsClient, type ITodayItem } from './today';
import type { IClock } from './when';

export const MENU = { today: 'Сегодня', add: 'Новый лид' } as const;
export const MENU_KEYBOARD = {
  keyboard: [[{ text: MENU.today }, { text: MENU.add }]],
  resize_keyboard: true,
  is_persistent: true,
};

const btn = (text: string, data: string): IButton => ({ text, callback_data: data });
const b = (s: string): string => `<b>${esc(s)}</b>`;
const clip = (s: string): string =>
  s.length > TELEGRAM.LINE_MAX ? `${s.slice(0, TELEGRAM.LINE_MAX - 1)}…` : s;
const lines = (...parts: (string | false)[]): string =>
  parts.filter((x): x is string => x !== false).join('\n');
const rows = <T>(list: readonly T[], size: number): T[][] =>
  Array.from({ length: Math.ceil(list.length / size) }, (_, i) =>
    list.slice(i * size, (i + 1) * size),
  );
/** Открывает CRM внутри Telegram: всю или сразу карточку лида. */
export const openApp = (text: string, origin: string, leadId?: string): IButton => ({
  text,
  web_app: { url: appUrl(origin, leadId) },
});
const TO_TODAY = btn('К списку «Сегодня»', 't:new');

const EXAMPLE = 'Кофейня Зерно, Марина, +7 900 000-00-12, позвонить завтра в 12';

export const howToAdd = (): IScreen => ({
  text: lines(
    b('Новый лид: напиши его одним сообщением'),
    '',
    `Например: <i>${EXAMPLE}</i>`,
    '',
    'Первым название или имя, дальше в любом порядке: телефон, ссылка, город, следующий шаг. Перед добавлением покажу, что понял.',
  ),
});

export const welcome = (login: string): IScreen => ({
  text: lines(
    `Готово, этот Telegram подключён к CRM человека ${b(login)}.`,
    '',
    'Напиши лида обычным сообщением, и я добавлю его в CRM. Кнопка «Сегодня» покажет дела на день, а «CRM» слева от поля ввода откроет всю CRM прямо здесь.',
    '',
    `Например: <i>${EXAMPLE}</i>`,
  ),
});

export const askLink = (login: string, code: string): IScreen => ({
  text: lines(
    `Подключить этот Telegram к CRM человека ${b(login)}?`,
    '',
    'Все лиды, которых ты сюда напишешь, попадут в эту CRM, и открываться она будет отсюда без пароля. Если ссылку прислал кто-то другой, нажми «Нет».',
  ),
  buttons: [[btn('Да, подключить', `k:y:${code}`), btn('Нет', 'k:n')]],
});

export const STRANGER: IScreen = {
  text: 'Этот Telegram не подключён к CRM. Открой в CRM «Настройки» и нажми «Подключить Telegram».',
};
export const CODE_DEAD: IScreen = {
  text: 'Ссылка уже не работает: она живёт 10 минут и открывается один раз. Нажми в «Настройках» CRM «Подключить Telegram» ещё раз.',
};
export const ASK_UNLINK: IScreen = {
  text: 'Отключить этот Telegram от CRM? Лиды и дела останутся в CRM.',
  buttons: [[btn('Оставить', 'u:n'), btn('Отключить', 'u:y')]],
};

// ---- Новый лид ----

const stepLine = (s: IStepDraft, clock: IClock): string =>
  `${stepWords({ nextActionType: s.type, next: s.text, waits: s.owner === 'client' })}, ${dueWords(s.date, s.time, clock)}`;

const draftLines = (d: ILeadDraft, clock: IClock): string =>
  lines(
    b(d.name),
    d.phone !== '' && `Телефон: ${esc([d.phone, ...d.morePhones].join(', '))}`,
    d.city !== '' && `Город: ${esc(d.city)}`,
    d.niche !== '' && `Ниша: ${esc(d.niche)}`,
    d.links.length > 0 && `Ссылки: ${esc(d.links.join(', '))}`,
    `Шаг: ${d.step ? esc(stepLine(d.step, clock)) : 'не назначен'}`,
    d.note !== '' && `Заметка: ${esc(d.note)}`,
  );

export const leadCheck = (id: string, d: ILeadDraft, clock: IClock): IScreen => ({
  text: lines(b('Добавить лида?'), '', draftLines(d, clock)),
  buttons: [
    [btn('Добавить', `l:add:${id}`)],
    [btn('Изменить', `l:e:${id}`), btn('Не добавлять', `l:x:${id}`)],
  ],
});

export const DRAFT_FIELDS = {
  name: 'Имя',
  phone: 'Телефон',
  step: 'Шаг',
  note: 'Заметка',
} as const;
export type TDraftField = keyof typeof DRAFT_FIELDS;
export const isDraftField = (v: unknown): v is TDraftField =>
  typeof v === 'string' && Object.hasOwn(DRAFT_FIELDS, v);

export const leadEdit = (id: string, d: ILeadDraft, clock: IClock): IScreen => ({
  text: lines(b('Что изменить?'), '', draftLines(d, clock)),
  buttons: [
    ...rows(
      Object.entries(DRAFT_FIELDS).map(([k, label]) => btn(label, `l:f:${id}:${k}`)),
      2,
    ),
    [btn('Назад', `l:v:${id}`)],
  ],
});

/** Быстрые шаги для нового лида. */
export const QUICK_STEPS = [
  { label: 'Написать сегодня', type: 'message', days: 0 },
  { label: 'Написать завтра', type: 'message', days: 1 },
  { label: 'Позвонить сегодня', type: 'call', days: 0 },
  { label: 'Позвонить завтра', type: 'call', days: 1 },
] as const;

const FIELD_ASK: Record<TDraftField, string> = {
  name: 'Напиши название или имя лида.',
  phone: 'Напиши номер телефона, например +7 900 000-00-12.',
  step: 'Выбери шаг или напиши свой, например: отправить демо в пятницу в 15.',
  note: 'Напиши заметку: она попадёт в историю лида.',
};
export const askField = (id: string, field: TDraftField): IScreen => ({
  text: FIELD_ASK[field],
  buttons: [
    ...(field === 'step'
      ? rows(
          QUICK_STEPS.map((q, i) => btn(q.label, `l:s:${id}:${i}`)),
          2,
        )
      : []),
    [btn('Назад', `l:v:${id}`)],
  ],
});
export const askName = (id: string): IScreen => ({
  text: 'Не понял, как назвать лида. Напиши название или имя.',
  buttons: [[btn('Не добавлять', `l:x:${id}`)]],
});

export const duplicate = (
  id: string,
  found: { name: string; phone: string; stage: string },
): IScreen => ({
  text: lines(
    b('Такой номер уже есть'),
    '',
    b(found.name || 'Без имени'),
    esc(found.phone),
    `Стадия: ${esc(found.stage)}`,
    '',
    'Нового лида не создал. Что сделать?',
  ),
  buttons: [
    [btn('Дописать к нему в историю', `l:note:${id}`)],
    [btn('Всё равно создать нового', `l:dup:${id}`)],
    [btn('Ничего не делать', `l:x:${id}`)],
  ],
});

export const linked = (origin: string): IScreen => ({
  text: 'Подключено.',
  buttons: [[openApp('Открыть CRM', origin)]],
});

export const added = (d: ILeadDraft, clock: IClock, origin: string, leadId: string): IScreen => ({
  text: lines(b('Лид добавлен'), '', draftLines(d, clock)),
  buttons: [[openApp('Открыть в CRM', origin, leadId)]],
});

// ---- «Сегодня» ----

export function todayList(
  id: string,
  items: readonly ITodayItem[],
  page: number,
  origin: string,
): IScreen {
  const app = [openApp('Открыть CRM', origin)];
  if (!items.length)
    return {
      text: lines(b('На сегодня дел нет'), '', 'Нового лида можно написать прямо сюда.'),
      buttons: [app],
    };
  const pages = Math.ceil(items.length / TELEGRAM.PAGE);
  const at = Math.min(Math.max(page, 0), pages - 1);
  const from = at * TELEGRAM.PAGE;
  const shown = items.slice(from, from + TELEGRAM.PAGE);
  let group = '';
  const body = shown.map((x, i) => {
    const head = x.group === group ? '' : `\n${b(x.group)}\n`;
    group = x.group;
    return `${head}${from + i + 1}. ${b(clip(x.title))}\n${esc(clip(x.about))}`;
  });
  const nav = [
    ...(at > 0 ? [btn('Назад', `t:p:${id}:${at - 1}`)] : []),
    ...(at < pages - 1 ? [btn('Дальше', `t:p:${id}:${at + 1}`)] : []),
  ];
  return {
    text: lines(b(`Сегодня: ${items.length}`), ...body, '', 'Нажми номер, чтобы открыть дело.'),
    buttons: [
      ...rows(
        shown.map((_, i) => btn(String(from + i + 1), `t:i:${id}:${from + i}`)),
        TELEGRAM.NUMBERS_IN_ROW,
      ),
      ...(nav.length ? [nav] : []),
      app,
    ],
  };
}

const waButton = (phone: string): IButton[] => {
  const { wa } = splitPhone(phone);
  return wa ? [{ text: 'WhatsApp', url: `https://wa.me/${wa}` }] : [];
};
const leadButtons = (ref: string, l: TLeadRecord, origin: string): IButton[][] => [
  [btn('Готово', `t:ok:${ref}`), btn('На завтра', `t:t:${ref}`)],
  [...waButton(l.phone), openApp('Открыть в CRM', origin, l.id)],
  [TO_TODAY],
];

export function leadCard(
  ref: string,
  l: TLeadRecord,
  stages: TFunnel,
  clock: IClock,
  origin: string,
): IScreen {
  const place = [l.niche, l.city].filter(Boolean).join(', ');
  return {
    text: lines(
      b(l.name || 'Без имени'),
      place !== '' && esc(place),
      l.phone !== '' && esc(l.phone),
      `Стадия: ${esc(leadStageLabel(l, stages))}`,
      '',
      `${b(stepWords({ ...l, waits: waitsClient(l) }))}\n${dueWords(l.nextDate, l.nextTime, clock)}`,
    ),
    buttons: leadButtons(ref, l, origin),
  };
}

export const itemCard = (ref: string, x: ITodayItem): IScreen => ({
  text: lines(b(x.title), esc(x.about)),
  buttons: [
    x.kind === 'task'
      ? [btn('Готово', `t:ok:${ref}`), btn('На завтра', `t:t:${ref}`)]
      : [btn('Продлил', `t:ok:${ref}`)],
    [TO_TODAY],
  ],
});

// ---- Закрытие шага ----

export const picksFor = (l: TLeadRecord): string[] =>
  resultPicks(USUAL_RESULT[l.nextActionType], waitsClient(l));

const closing = (l: TLeadRecord): string =>
  `Закрываем шаг: ${b(stepWords({ ...l, waits: waitsClient(l) }))}\n${esc(l.name)}`;

export const askResult = (id: string, l: TLeadRecord): IScreen => ({
  text: lines(closing(l), '', b('1. Что произошло?')),
  buttons: [
    ...rows(
      picksFor(l).map((p, i) => btn(p, `s:r:${id}:${i}`)),
      2,
    ),
    [btn('✏️ Свой вариант', `s:ro:${id}`)],
    [TO_TODAY],
  ],
});
export const askOwnResult = (id: string): IScreen => ({
  text: 'Напиши одним сообщением, что произошло. Запишу это в историю лида.',
  buttons: [[btn('Назад к кнопкам', `s:b:${id}`)]],
});

/** «Что дальше» одной кнопкой. */
export const NEXT_PICKS: readonly {
  label: string;
  step?: { owner: 'me' | 'client'; type: 'message' | 'call' | 'followup'; days: number };
  stage?: 'pause' | 'lost';
}[] = [
  { label: 'Жду ответа до завтра', step: { owner: 'client', type: 'followup', days: 1 } },
  { label: 'Написать через 3 дня', step: { owner: 'me', type: 'message', days: 3 } },
  { label: 'Позвонить завтра', step: { owner: 'me', type: 'call', days: 1 } },
  { label: 'Без шага' },
  { label: 'В паузу', stage: 'pause' },
  { label: 'В отказ', stage: 'lost' },
];
export const askNext = (id: string, l: TLeadRecord, result: string): IScreen => ({
  text: lines(closing(l), `Итог: ${esc(result)}`, '', b('2. Что дальше?')),
  buttons: [
    ...rows(
      NEXT_PICKS.map((p, i) => btn(p.label, `s:n:${id}:${i}`)),
      2,
    ),
    [btn('✏️ Свой вариант', `s:no:${id}`)],
    [btn('Назад', `s:b:${id}`)],
  ],
});
export const askOwnNext = (id: string): IScreen => ({
  text: 'Напиши следующий шаг своими словами. Например: <i>отправить КП в пятницу в 15</i>',
  buttons: [[btn('Назад к кнопкам', `s:nb:${id}`)]],
});

export const DAY_PICKS = [
  { label: 'Сегодня', days: 0 },
  { label: 'Завтра', days: 1 },
  { label: 'Через 3 дня', days: 3 },
  { label: 'Через неделю', days: 7 },
] as const;
export const askDay = (id: string, s: IStepDraft): IScreen => ({
  text: lines(
    b(stepWords({ nextActionType: s.type, next: s.text, waits: s.owner === 'client' })),
    '',
    'На какой день?',
  ),
  buttons: [
    ...rows(
      DAY_PICKS.map((d) => btn(d.label, `s:d:${id}:${d.days}`)),
      2,
    ),
    [btn('Написать заново', `s:no:${id}`)],
  ],
});
export const checkNext = (id: string, result: string, s: IStepDraft, clock: IClock): IScreen => ({
  text: lines(b('Записать?'), '', `Итог: ${esc(result)}`, `Дальше: ${esc(stepLine(s, clock))}`),
  buttons: [[btn('Записать', `s:ok:${id}`), btn('Написать заново', `s:no:${id}`)]],
});

export const stepSaved = (
  l: TLeadRecord,
  input: TCompleteStepInput,
  stages: TFunnel,
  clock: IClock,
  origin: string,
): IScreen => {
  const n = input.next;
  const after = input.stage
    ? `Стадия: ${esc(stageName(input.stage, stages))}`
    : n
      ? `Дальше: ${esc(stepLine({ ...n, time: n.time ?? '' }, clock))}`
      : 'Следующий шаг не назначен';
  return {
    text: lines(b(`Записал: ${l.name}`), `Итог: ${esc(input.result)}`, after),
    buttons: [[TO_TODAY], [openApp('Открыть в CRM', origin, l.id)]],
  };
};

// ---- Уведомления: приходят сами ----

const ASK_NOTIFY = btn('Что присылать', 'n:show');

/** Утренняя сводка. Пустого дня здесь не бывает: тогда бот молчит. */
export function digest(items: readonly ITodayItem[], time: string, clock: IClock): IScreen {
  const late = items.filter((x) => x.group === LATE_GROUP || (x.due && x.due < clock.today)).length;
  const first = items.find((x) => x.time && x.group !== LATE_GROUP);
  return {
    text: lines(
      b(digestText(items.length - late, late, time)),
      first !== undefined &&
        `\nПервое по времени: ${esc(clip(first.title))}\n${esc(clip(first.about))}`,
    ),
    buttons: [[btn('Показать дела', 't:new')], [ASK_NOTIFY]],
  };
}

/** Напоминание о шаге: главное в первых двух строках, их видно на заблокированном экране. */
export const stepReminder = (
  ref: string,
  l: TLeadRecord,
  clock: IClock,
  origin: string,
): IScreen => ({
  text: lines(
    b(l.name || 'Без имени'),
    esc(
      `${l.nextTime < clock.time && l.nextDate === clock.today ? 'Пора. ' : ''}${stepWords({ ...l, waits: false })}, ${dueWords(l.nextDate, l.nextTime, clock)}`,
    ),
    l.phone !== '' && esc(l.phone),
  ),
  buttons: leadButtons(ref, l, origin),
});

export const demoOpened = (
  d: { name: string; phone: string; leadId: string | null },
  time: string,
  origin: string,
): IScreen => ({
  text: lines(b(d.name || 'Демо'), `Открыли демо в ${time}. Хороший момент написать.`),
  buttons: [
    [
      ...waButton(d.phone),
      d.leadId ? openApp('Открыть в CRM', origin, d.leadId) : openApp('Открыть CRM', origin),
    ],
  ],
});

/** Переключатели уведомлений: ключ в кнопке и поле настроек. */
export const NOTIFY_FLAGS = {
  digest: { field: 'tgDigest', label: 'Утренняя сводка' },
  steps: { field: 'tgSteps', label: 'Напоминания о шагах' },
  demo: { field: 'tgDemo', label: 'Лид открыл демо' },
} as const;

export const notifySettings = (s: IUserSettings): IScreen => ({
  text: lines(
    b('Что присылать'),
    '',
    `Сводка приходит в ${s.digestTime}, время меняется в «Настройках» CRM. Напоминание приходит за 10 минут до шага, если у него указано время.`,
    '',
    'Нажми, чтобы включить или выключить.',
  ),
  buttons: [
    ...Object.entries(NOTIFY_FLAGS).map(([key, { field, label }]) => [
      btn(`${s[field] ? '✅' : '⬜️'} ${label}`, `n:${key}`),
    ]),
    [TO_TODAY],
  ],
});
