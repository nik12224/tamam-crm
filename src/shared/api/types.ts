// Типы общие с Worker: берём из серверного домена, чтобы фронт и API не разошлись.
export type { LeadDto } from '../../server/domain/leadDto';
export type { SiteRecord as SiteDto, SiteKind } from '../../server/domain/site';
export type { Stage } from '../../server/domain/stages';
export type { NextOwner, NextType } from '../../server/domain/nextAction';
