import type { TLeadDto } from '../../shared/api/types';
import { dueLabel, isTracked, silentLabel, stepState } from './step';
import { stepLabel } from './ui/stepMeta';

export type TStepTone = 'none' | 'warn' | 'amber' | 'overdue' | 'today' | 'later';

/** Что показать про шаг лида в таблице и на карточке: текст, срок и цвет. */
export function stepCell(l: TLeadDto): { text: string; label: string; tone: TStepTone } {
  if (!isTracked(l)) return { text: '', label: '', tone: 'none' };
  if (!l.nextDate && l.nextActionOwner !== 'client')
    return { text: 'Нет шага', label: '', tone: 'warn' };
  const tone = l.nextActionOwner === 'client' ? 'amber' : stepState(l);
  const label = l.nextActionOwner === 'client' ? silentLabel(l) : dueLabel(l);
  return { text: l.next || stepLabel(l), label, tone };
}
