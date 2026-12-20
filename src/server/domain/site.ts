export const SITE_KINDS = ['mine', 'client', 'demo', 'razbor'] as const;
export type TSiteKind = (typeof SITE_KINDS)[number];

/** Как тип сайта называется по-русски (для нейросети и журнала её действий). */
export const SITE_KIND_LABELS: Record<TSiteKind, string> = {
  mine: 'Мой',
  client: 'Клиента',
  demo: 'Демо',
  razbor: 'Разбор',
};

export interface ISiteRecord {
  id: string;
  leadId: string | null;
  title: string;
  kind: TSiteKind;
  url: string;
  city: string;
  niche: string;
  note: string;
  created: number;
  updated: number;
}
