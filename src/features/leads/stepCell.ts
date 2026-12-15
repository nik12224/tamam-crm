import type { TLeadDto } from '../../shared/api/types';
import { dueLabel, isOpen, silentLabel, stepState } from './step';
import { NEXT_TYPE_LABELS } from './ui/stepMeta';

export type TStepTone = 'none' | 'warn' | 'amber' | 'overdue' | 'today' | 'later';

/** Что показать про шаг лида в таблице и на карточке: текст, срок и цвет. */
export function stepCell(l: TLeadDto): { text: string; label: string; tone: TStepTone } {
  if (!isOpen(l)) return { text: '', label: '', tone: 'none' };
  if (!l.nextDate && l.nextActionOwner !== 'client')
    return { text: 'Нет шага', label: '', tone: 'warn' };
  const tone = l.nextActionOwner === 'client' ? 'amber' : stepState(l);
  const label = l.nextActionOwner === 'client' ? silentLabel(l) : dueLabel(l);
  return { text: l.next || NEXT_TYPE_LABELS[l.nextActionType], label, tone };
}
