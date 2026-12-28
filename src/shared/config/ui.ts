import { MS_PER_MINUTE, MS_PER_SECOND } from './time';
/** Числа интерфейса: размеры, лимиты и задержки. Правим тут, а не по файлам. */

/** Сколько знаков в имени и значении своего поля клиента. */
export const CUSTOM_FIELD_KEY_MAX = 40;
export const CUSTOM_FIELD_VALUE_MAX = 200;
/** Длина текста в поле, которое правится на месте. */
export const INLINE_FIELD_MAX = 500;
/** Заметка проекта: сколько знаков осталось, показываем, когда их меньше этого. */
export const NOTE_LEFT_FROM = 500;
/** Подпись ссылки без названия обрезаем до этой длины. */
export const LINK_LABEL_MAX = 40;
/** Поиск по цифрам телефона включается с этого числа цифр. */
export const SEARCH_MIN_DIGITS = 3;
/** Сколько ближайших шагов показываем в «Дальше на неделе». */
export const WEEK_PREVIEW_COUNT = 6;
/** Клиент молчит дольше этого числа дней: «горячий» (пора дожимать). */
export const HOT_SILENT_DAYS = 3;
/** Шкала молчания: сколько дней = полная полоса и минимум, чтобы полоса была видна. */
export const METER_FULL_DAYS = 7;
export const METER_MIN_PERCENT = 6;
export const PERCENT = 100;
/** Быстрый срок «+3 дня» в выборе даты. */
export const QUICK_SHORT_DAYS = 3;
/** Сколько строк-заглушек показываем при загрузке. */
export const SKELETON_ROWS = 4;
/** Шапка получает тень после прокрутки на столько пикселей. */
export const SCROLL_SHADOW_PX = 24;
/** Шапка снова разворачивается, когда страница почти у самого верха. */
export const HEADER_EXPAND_PX = 4;
/** Сжимаем шапку, только если страницу есть куда листать после сжатия. */
export const HEADER_ROOM_PX = 240;
/** Сколько повторов чтения при временном сбое. */
export const READ_RETRIES = 2;
/** Сколько уведомлений видно одновременно. */
export const MAX_TOASTS = 3;
/** Сколько мс висит уведомление: обычное и с кнопкой «Повторить». */
export const TOAST_MS = 4500;
export const TOAST_WITH_ACTION_MS = 9000;
/** Сколько мс стекло следит за панелью, пока идёт её анимация появления. */
export const GLASS_FOLLOW_MS = 450;
/** Ширина экрана, с которой панель лида плавает стеклом справа. Уже: полноэкранный лист. */
export const PANEL_GLASS_MIN_WIDTH = 761;
/** Импорт: файл и вставленный текст не больше этих размеров. */
export const MAX_IMPORT_FILE_BYTES = 20_000_000;
export const MAX_IMPORT_TEXT_CHARS = 20_000_000;

/** Перетаскивание карточек: мышь начинает после сдвига, палец после удержания (иначе не прокрутить). */
export const MOUSE_DRAG_DISTANCE_PX = 6;
export const TOUCH_DRAG_DELAY_MS = 350;
export const TOUCH_DRAG_TOLERANCE_PX = 8;
/** Ширина экрана, до которой работает телефонная вёрстка (как в стилях). */
export const MOBILE_MAX_WIDTH = 760;
/** Свайп вниз закрывает лист: сколько пикселей тянуть и какая доля высоты листа, что меньше. */
export const SWIPE_CLOSE_PX = 110;
export const SWIPE_CLOSE_RATIO = 0.25;
/** С какого сдвига палец считается свайпом, а не нажатием. */
export const SWIPE_START_PX = 8;
/** Длительность ухода листа вниз и возврата на место, мс. */
export const SWIPE_ANIM_MS = 180;
/** Запас после анимации, чтобы вернуть лист на место, если закрыть его не дали, мс. */
export const SWIPE_RESET_GAP_MS = 50;
/** Плашку-уведомление смахивают: на сколько пикселей её надо сдвинуть, чтобы она закрылась. */
export const SWIPE_AWAY_PX = 56;
/** Во сколько раз плашка бледнеет по мере сдвига: на этом расстоянии она почти прозрачна. */
export const SWIPE_FADE_PX = 200;
/** Свайп строки дела вбок: с какого сдвига срабатывает действие и дальше какого строка едет туго, px. */
export const ROW_SWIPE_FIRE_PX = 64;
export const ROW_SWIPE_MAX_PX = 96;
/** За пределом и в сторону без действия строка идёт за пальцем с таким коэффициентом. */
export const ROW_SWIPE_RUBBER = 0.2;
/** После свайпа нажатие на строку не считается: столько мс гасим клик. */
export const ROW_SWIPE_CLICK_GUARD_MS = 400;
/** Галочка дела сначала закрашивается, потом дело закрывается, мс. */
export const CHECK_ANIM_MS = 320;
/** Отступ окошка от кнопки на компьютере, px. */
export const POPOVER_OFFSET_PX = 8;
/** Живое обновление: раз в столько секунд страница спрашивает сервер, менялись ли данные. */
const LIVE_POLL_SECONDS = 4;
export const LIVE_POLL_MS = LIVE_POLL_SECONDS * MS_PER_SECOND;
/** Без связи дольше этого (мс) показываем одно уведомление, раньше молчим и тихо повторяем. */
export const LIVE_OFFLINE_WARN_MS = MS_PER_MINUTE;
/** Запасное полное обновление данных раз в столько минут на случай, если счётчик что-то пропустил. */
const DATA_FALLBACK_MINUTES = 5;
export const DATA_FALLBACK_REFETCH_MS = DATA_FALLBACK_MINUTES * MS_PER_MINUTE;
/** CRM внутри Telegram: сколько мс ждём его скрипт перед первым экраном. */
export const TELEGRAM_SCRIPT_WAIT_MS = 1500;
/** «Этап готов»: дорога трогается через столько мс, чтобы движение успели заметить. */
export const ROAD_MOVE_DELAY_MS = 450;
/** Показанный пароль сам прячется через столько мс. */
const PASSWORD_SHOWN_SECONDS = 30;
export const PASSWORD_SHOWN_MS = PASSWORD_SHOWN_SECONDS * MS_PER_SECOND;
