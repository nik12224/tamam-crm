export const SITE_KINDS = ['mine', 'client', 'demo', 'razbor'] as const;
export type SiteKind = (typeof SITE_KINDS)[number];

export interface SiteRecord {
  id: string;
  leadId: string | null;
  title: string;
  kind: SiteKind;
  url: string;
  city: string;
  niche: string;
  note: string;
  created: number;
  updated: number;
}
