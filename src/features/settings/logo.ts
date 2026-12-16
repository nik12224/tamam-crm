import { SETTINGS } from '../../server/domain/userSettings';

const SIZE = 128;
/* eslint-disable @typescript-eslint/no-magic-numbers -- качество сжатия WebP, от лучшего к худшему */
const QUALITY_STEPS = [0.9, 0.75, 0.6, 0.45];
/* eslint-enable @typescript-eslint/no-magic-numbers */
const MAX_FILE_BYTES = 5_000_000;

/** Картинка человека превращается в квадрат 128 px (WebP) и строку: так она влезает в настройки. */
export async function fileToLogo(file: File): Promise<string> {
  if (!/^image\/(png|jpeg|webp)$/.test(file.type))
    throw new Error('Нужна картинка PNG, JPEG или WebP.');
  if (file.size > MAX_FILE_BYTES)
    throw new Error('Картинка слишком большая. Выберите меньше 5 МБ.');
  const bmp = await createImageBitmap(file);
  const canvas = document.createElement('canvas');
  canvas.width = SIZE;
  canvas.height = SIZE;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Браузер не смог обработать картинку.');
  // по центру, с обрезкой до квадрата
  const side = Math.min(bmp.width, bmp.height);
  ctx.drawImage(bmp, (bmp.width - side) / 2, (bmp.height - side) / 2, side, side, 0, 0, SIZE, SIZE);
  bmp.close();
  for (const q of QUALITY_STEPS) {
    const url = canvas.toDataURL('image/webp', q);
    if (url.length <= SETTINGS.LOGO_MAX_CHARS) return url;
  }
  throw new Error('Не получилось уменьшить картинку. Выберите попроще.');
}
