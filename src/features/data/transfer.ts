/** Один документ в файле обмена: идентификатор и тело в формате старой CRM. */
export interface ITransferDoc {
  id: string;
  data: Record<string, unknown>;
}

export interface ITransferFile {
  v: 1;
  exported: string;
  leads: ITransferDoc[];
  sites: ITransferDoc[];
}

export type TParseResult =
  { ok: true; file: ITransferFile; skipped: number } | { ok: false; error: string };

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

/** Файл экспорта в формате старой CRM: {v:1, exported, leads:[{id,data}], sites:[{id,data}]}. */
export function buildExport(
  leads: ITransferDoc[],
  sites: ITransferDoc[],
  now = new Date(),
): ITransferFile {
  return { v: 1, exported: now.toISOString(), leads, sites };
}

/** Имя файла: tamam-crm-2026-12-15.json по местной дате. */
export function exportFileName(now = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `tamam-crm-${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}.json`;
}

const cleanDocs = (arr: unknown[]): { docs: ITransferDoc[]; skipped: number } => {
  const docs: ITransferDoc[] = [];
  let skipped = 0;
  for (const x of arr) {
    if (isRecord(x) && typeof x.id === 'string' && x.id.trim() && isRecord(x.data)) {
      docs.push({ id: x.id.trim(), data: x.data });
    } else skipped++;
  }
  return { docs, skipped };
};

/** Разбор текста импорта: понятная ошибка или файл без битых записей (их число в skipped). */
export function parseImport(text: string): TParseResult {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return { ok: false, error: 'Это не похоже на экспорт. Нужен файл или текст целиком.' };
  }
  if (!isRecord(raw) || !Array.isArray(raw.leads) || !Array.isArray(raw.sites))
    return { ok: false, error: 'В файле нет лидов и сайтов.' };
  const leads = cleanDocs(raw.leads);
  const sites = cleanDocs(raw.sites);
  return {
    ok: true,
    file: {
      v: 1,
      exported: typeof raw.exported === 'string' ? raw.exported : '',
      leads: leads.docs,
      sites: sites.docs,
    },
    skipped: leads.skipped + sites.skipped,
  };
}
