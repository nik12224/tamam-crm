// Типы общие с Worker: берём из серверного домена, чтобы фронт и API не разошлись.
export type { TLeadDto } from '../../server/domain/leadDto';
export type { ISiteRecord as SiteDto, TSiteKind } from '../../server/domain/site';
export type { TStage } from '../../server/domain/stages';
export type { TNextOwner, TNextType } from '../../server/domain/nextAction';
export type { IHistoryItem } from '../../server/domain/lead';
export type {
  TLeadCreateInput as LeadCreate,
  TLeadPatchInput as LeadPatch,
  TCompleteStepInput,
} from '../../server/validation/lead';
