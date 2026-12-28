/**
 * Разбор обычного сообщения на поля лида: «Кофейня Зерно, Марина, +7 900 000-00-12, звонить завтра в 12».
 * Только правила, без нейросети: то, что не распознали, не теряется, а уходит в заметку.
 */
import { formatPhone } from '../../shared/lib/phone';
import { LIMITS } from '../config/limits';
import type { TNextOwner, TNextType } from '../domain/nextAction';
import { findWhen, word, type IClock } from './when';

export interface IStepDraft {
  owner: TNextOwner;
  type: TNextType;
  text: string;
  date: string;
  time: string;
}

export interface ILeadDraft {
  name: string;
  phone: string;
  /** Остальные номера из сообщения. */
  morePhones: string[];
  city: string;
  niche: string;
  links: string[];
  note: string;
  step: IStepDraft | null;
  /** Исходное сообщение: его дописываем, если такой лид уже есть. */
  raw: string;
}

/** Города и ниши, которые уже встречались у лидов человека. */
export interface IKnownWords {
  cities: ReadonlySet<string>;
  niches: ReadonlySet<string>;
}

const GAP = '[ \\t()-]*';
const PHONES: readonly RegExp[] = [
  `\\+?994(?:${GAP}\\d){9}`,
  `(?:\\+?7|8)(?:${GAP}\\d){10}`,
  `\\+\\d(?:${GAP}\\d){9,14}`,
  `9(?:${GAP}\\d){9}`,
  `0(?:${GAP}\\d){9}`,
].map((x) => new RegExp(`(?<![\\d+])${x}(?!\\d)`, 'g'));
const LINK = /(?<![\w@.-])(?:https?:\/\/)?(?:[a-z0-9-]+\.)+[a-z]{2,}(?:[/?#][^\s,;]*)?/gi;

const RU_LENGTH = 11;
const RU_SHORT = 10;

/** Номер в том же виде, в каком его пишет форма «Новый лид». */
export function nicePhone(raw: string): string {
  let d = raw.replace(/\D/g, '');
  if (raw.trim().startsWith('+') && !/^(7|994)/.test(d)) return `+${d}`;
  if (d.length === RU_LENGTH && d.startsWith('8')) d = `7${d.slice(1)}`;
  else if (d.length === RU_SHORT && d.startsWith('0')) d = `994${d.slice(1)}`;
  return formatPhone(d);
}

const VERBS: readonly [TNextType, string][] = [
  ['call', '(?:по|пере|со)?звон(?:ить(?:ся)?|ю|имся|ок)|созвон|набрать'],
  ['meeting', 'встреч[аиу]|встрет(?:иться|имся|ить)'],
  ['followup', 'дожать|дожим|напомн(?:ить|ю)'],
  [
    'message',
    '(?:на|до)писать|напиш[иу]|отправ(?:ить|лю)|скин(?:уть|у)|ответить|сообщить|спросить|уточнить|показать|сделать|подготовить|узнать',
  ],
];
const WAIT = 'жд(?:у|ать|[её]м)';
const VERB = word([WAIT, ...VERBS.map(([, x]) => x)].join('|'));
const DEMO = /(?<!\p{L})(?:демо|макет)/iu;
/** Одно действие без подробностей («позвонить ему»): тип шага и так всё говорит. */
const BARE = new RegExp(
  `^(?:${[WAIT, ...VERBS.map(([, x]) => x)].join('|')})(?:\\s+(?:ему|ей|им|клиенту))?$`,
  'iu',
);

const EDGE = /^[\s,.;:!-]+|[\s,;:-]+$/g;
const tidy = (s: string): string =>
  s
    .replace(/\s+/g, ' ')
    .replace(/ (?=[,.;:])/g, '')
    .replace(EDGE, '')
    .replace(/\.$/, '');
const upper = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);

/** «Отправить КП в пятницу в 15»: что сделать, тип шага, день и время. */
export function parseStep(text: string, clock: IClock): IStepDraft {
  const when = findWhen(text, clock);
  const phrase = tidy(when.rest);
  const waits = new RegExp(`^${word(WAIT).source}`, 'iu').test(phrase);
  const type = waits
    ? 'followup'
    : (VERBS.find(([kind, x]) => kind !== 'message' && word(x).test(phrase))?.[0] ??
      (DEMO.test(phrase) ? 'demo' : 'message'));
  const body = waits ? tidy(phrase.replace(word(WAIT), '')) : phrase;
  return {
    owner: waits ? 'client' : 'me',
    type,
    text: BARE.test(phrase) ? '' : upper(body).slice(0, LIMITS.LINE),
    date: when.date,
    time: when.time,
  };
}

const COMMAND =
  /^\s*(?:добавь|добавить|создай|запиши|новый)\s+(?:нового\s+)?(?:лида?|клиента?)(?![\p{L}])\s*:?/iu;
const LABELS: readonly ['name' | 'city' | 'niche', RegExp][] = [
  ['name', /^(?:имя|название)\s*:\s*(.+)$/iu],
  ['city', /^(?:город\s*:?\s+|г\.\s*)(.+)$/iu],
  ['niche', /^ниша\s*:?\s+(.+)$/iu],
];
/** «Марина, надо позвонить»: служебное слово перед действием не часть имени. */
const FILLER = word('(?:нужно|надо|потом|и)\\s*$');

export function parseLead(message: string, clock: IClock, known: IKnownWords): ILeadDraft {
  const raw = message.trim();
  let text = raw.replace(COMMAND, '');
  const links: string[] = [];
  text = text.replace(LINK, (m) => {
    links.push(m.replace(/[.!)]+$/, ''));
    return ', ';
  });
  const phones: string[] = [];
  for (const re of PHONES) {
    text = text.replace(re, (m) => {
      const phone = nicePhone(m);
      if (!phones.includes(phone)) phones.push(phone);
      return ', ';
    });
  }

  const field = { name: '', city: '', niche: '' };
  const steps: string[] = [];
  const rest: string[] = [];
  for (const part of text.split(/[\n,;]+|(?<=[\p{L}\d]{2})\.\s+/u)) {
    const starts = [part.match(VERB)?.index ?? -1, findWhen(part, clock).at].filter((x) => x >= 0);
    const cut = starts.length ? Math.min(...starts) : part.length;
    const step = tidy(part.slice(cut));
    if (step) steps.push(step);
    const words = tidy(part.slice(0, cut).replace(FILLER, ''));
    if (!/[\p{L}\d]/u.test(words)) continue;
    const label = LABELS.find(([, re]) => re.test(words));
    const low = words.toLowerCase();
    if (label) field[label[0]] = words.match(label[1])![1]!.trim();
    else if (field.name || rest.length) {
      if (!field.city && known.cities.has(low)) field.city = words;
      else if (!field.niche && known.niches.has(low)) field.niche = words;
      else rest.push(words);
    } else if (/\p{L}/u.test(words)) field.name = words;
    else rest.push(words);
  }

  return {
    name: upper(field.name).slice(0, LIMITS.NAME),
    phone: phones[0] ?? '',
    morePhones: phones.slice(1),
    city: field.city.slice(0, LIMITS.SHORT),
    niche: field.niche.slice(0, LIMITS.SHORT),
    links: links.slice(0, LIMITS.LINKS_COUNT),
    note: rest.join(', ').slice(0, LIMITS.LONG),
    step: steps.length ? parseStep(steps.join(' '), clock) : null,
    raw,
  };
}
