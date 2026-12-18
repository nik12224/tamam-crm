/** Одна запись журнала изменений (CHANGELOG.md). */
export interface IRelease {
  version: string;
  /** ГГГГ-ММ-ДД. */
  date: string;
  notes: string[];
}

export type TReleaseKind = 'major' | 'minor' | 'patch';

const HEAD = /^##\s+(\d+\.\d+\.\d+)\s*\|\s*(\d{4}-\d{2}-\d{2})\s*$/;
const VERSION_PARTS = 3;

/** Разбирает CHANGELOG.md: заголовок `## 1.14.0 | 2026-12-18` и строки `- текст`. Свежие записи первыми. */
export function parseChangelog(raw: string): IRelease[] {
  const out: IRelease[] = [];
  let cur: IRelease | null = null;
  for (const line of raw.split(/\r?\n/)) {
    const head = HEAD.exec(line.trim());
    if (head) {
      cur = { version: head[1]!, date: head[2]!, notes: [] };
      out.push(cur);
    } else if (cur && /^\s*-\s+\S/.test(line)) {
      cur.notes.push(line.replace(/^\s*-\s+/, '').trim());
    }
  }
  return out.sort((a, b) => compareVersions(b.version, a.version));
}

const parts = (v: string): number[] => {
  const p = v.split('.').map((x) => Number.parseInt(x, 10));
  return Array.from({ length: VERSION_PARTS }, (_, i) => (Number.isFinite(p[i]) ? p[i]! : 0));
};

/** Больше нуля, если a новее b. */
export function compareVersions(a: string, b: string): number {
  const x = parts(a);
  const y = parts(b);
  for (let i = 0; i < VERSION_PARTS; i++) if (x[i] !== y[i]) return x[i]! - y[i]!;
  return 0;
}

/** Вид версии по числам: 2.0.0 мажорная, 1.15.0 минорная, 1.14.1 патч. */
export function kindOf(version: string): TReleaseKind {
  const [, minor, patch] = parts(version);
  if (minor === 0 && patch === 0) return 'major';
  return patch === 0 ? 'minor' : 'patch';
}

const MAX_SHOWN = 4;

/**
 * Что показать в окне «Что нового»: записи новее той версии, что человек уже видел.
 * Окно открываем, только если среди них есть минорная или мажорная. Если человек ещё ничего не
 * видел (seen пусто), показываем самую свежую минорную.
 */
export function releasesToShow(
  seen: string | null,
  current: string,
  all: readonly IRelease[],
  /** Человек сам нажал «Обновить»: показываем и исправления, он ждёт, что изменилось. */
  afterUpdate = false,
): IRelease[] {
  const upTo = all.filter((r) => compareVersions(r.version, current) <= 0);
  if (afterUpdate) {
    const fresh = seen
      ? upTo.filter((r) => compareVersions(r.version, seen) > 0)
      : upTo.slice(0, 1);
    return fresh.slice(0, MAX_SHOWN);
  }
  const fresh = seen
    ? upTo.filter((r) => compareVersions(r.version, seen) > 0)
    : upTo.filter((r) => kindOf(r.version) !== 'patch').slice(0, 1);
  return fresh.some((r) => kindOf(r.version) !== 'patch') ? fresh.slice(0, MAX_SHOWN) : [];
}
