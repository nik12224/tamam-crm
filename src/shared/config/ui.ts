/** Числа интерфейса: размеры, лимиты и задержки. Правим тут, а не по файлам. */

/** Сколько знаков в имени и значении своего поля клиента. */
export const CUSTOM_FIELD_KEY_MAX = 40;
export const CUSTOM_FIELD_VALUE_MAX = 200;
/** Длина текста в поле, которое правится на месте. */
export const INLINE_FIELD_MAX = 500;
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
