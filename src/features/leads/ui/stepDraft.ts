import type { TNextOwner, TNextType } from '../../../shared/api/types';
import { addDaysIso, todayIso } from '../../../shared/lib/date';

export interface IStepDraft {
  owner: TNextOwner;
  type: TNextType;
  text: string;
  date: string;
  time: string;
}

export const emptyDraft = (
  owner: TNextOwner = 'me',
  type: TNextType = 'message',
  days = 0,
): IStepDraft => ({
  owner,
  type,
  text: '',
  date: addDaysIso(todayIso(), days),
  time: '',
});
