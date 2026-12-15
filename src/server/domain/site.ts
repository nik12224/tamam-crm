export const SITE_KINDS = ['mine', 'client', 'demo', 'razbor'] as const;
export type TSiteKind = (typeof SITE_KINDS)[number];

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
