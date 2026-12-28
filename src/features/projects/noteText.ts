export interface INotePart {
  text: string;
  /** Адрес, если этот кусок ссылка. */
  href?: string;
}

const LINK = /https?:\/\/[^\s<>«»"]+/gi;
/** Точка, запятая или скобка в конце фразы не часть адреса. */
const TAIL = /[.,;:!?)\]]+$/;

/** Делит заметку на обычный текст и ссылки. Склеенные обратно куски равны исходному тексту. */
export function noteParts(text: string): INotePart[] {
  const parts: INotePart[] = [];
  let from = 0;
  for (const m of text.matchAll(LINK)) {
    const href = m[0].replace(TAIL, '');
    if (m.index > from) parts.push({ text: text.slice(from, m.index) });
    parts.push({ text: href, href });
    from = m.index + href.length;
  }
  if (from < text.length) parts.push({ text: text.slice(from) });
  return parts;
}
