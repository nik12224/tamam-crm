import { inTelegram, TELEGRAM_NO_FILES } from '../../shared/lib/telegram';
import {
  EXTRAS_LIMITS,
  FILE_PART_BYTES,
  MAX_FILE_BYTES,
  partCount,
} from '../../server/config/extras';
import type { IProjectFile } from '../../server/domain/projectExtras';
import { api, apiText } from '../../shared/api/client';
import { ApiError } from '../../shared/api/errors';
import { HTTP_STATUS } from '../../shared/config/http';
import { PERCENT } from '../../shared/config/ui';

const partUrl = (id: string, pos: number): string => `/api/v2/files/${id}/parts/${pos}`;

/** Кусок файла в base64: переводит сам браузер. */
const toBase64 = (blob: Blob): Promise<string> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const url = String(reader.result);
      resolve(url.slice(url.indexOf(',') + 1));
    };
    reader.onerror = () => reject(new Error('Файл не прочитался. Выбери его ещё раз.'));
    reader.readAsDataURL(blob);
  });

/** Имя короче предела, но расширение остаётся: по нему файл потом открывается. */
export function fitName(name: string): string {
  const clean = name.trim() || 'Файл';
  if (clean.length <= EXTRAS_LIMITS.TITLE) return clean;
  const dot = clean.lastIndexOf('.');
  const ext = dot > 0 && clean.length - dot <= EXTRAS_LIMITS.TITLE / 2 ? clean.slice(dot) : '';
  return clean.slice(0, EXTRAS_LIMITS.TITLE - ext.length) + ext;
}

/** Загружает файл в CRM частями. Если не получилось, начатое убирает, чтобы не занимало место. */
export async function uploadFile(
  projectId: string,
  file: File,
  onProgress: (percent: number) => void,
): Promise<void> {
  if (file.size > MAX_FILE_BYTES) throw new ApiError(HTTP_STATUS.PAYLOAD_TOO_LARGE, 'file_too_big');
  if (file.size === 0) throw new Error('Файл пустой.');
  const { file: made } = await api<{ file: IProjectFile }>('/api/v2/files/upload', {
    method: 'POST',
    body: {
      projectId,
      title: fitName(file.name),
      mime: file.type.slice(0, EXTRAS_LIMITS.MIME),
      size: file.size,
    },
  });
  const total = partCount(file.size);
  try {
    for (let pos = 0; pos < total; pos++) {
      const start = pos * FILE_PART_BYTES;
      const text = await toBase64(file.slice(start, start + FILE_PART_BYTES));
      await api(partUrl(made.id, pos), { method: 'PUT', text });
      onProgress(Math.round(((pos + 1) / total) * PERCENT));
    }
  } catch (err) {
    await api(`/api/v2/files/${made.id}`, { method: 'DELETE' }).catch(() => null);
    throw err;
  }
}

const URL_KEEP_MS = 60_000;

/**
 * Скачивает файл из CRM. Тип всегда «просто файл»: загруженная страница или картинка SVG
 * не должна открыться на адресе CRM и получить доступ к данным.
 */
export async function downloadFile(file: IProjectFile): Promise<void> {
  if (inTelegram()) throw new Error(TELEGRAM_NO_FILES);
  const parts: Uint8Array<ArrayBuffer>[] = [];
  for (let pos = 0; pos < partCount(file.size); pos++) {
    const bin = atob(await apiText(partUrl(file.id, pos)));
    parts.push(Uint8Array.from(bin, (ch) => ch.charCodeAt(0)));
  }
  const url = URL.createObjectURL(new Blob(parts, { type: 'application/octet-stream' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = file.title;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), URL_KEEP_MS);
}

const KB = 1000;
/** «1,4 МБ», «320 КБ». */
export function sizeLabel(bytes: number): string {
  const mb = bytes / (KB * KB);
  if (mb >= 1) return `${mb.toLocaleString('ru-RU', { maximumFractionDigits: 1 })} МБ`;
  return `${Math.max(1, Math.round(bytes / KB))} КБ`;
}
