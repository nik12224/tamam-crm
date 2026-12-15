import { todayIso } from '../features/leads/today';
import { StagePreview } from './StagePreview';

const open = (st: string) => st !== 'pause' && st !== 'lost';

export function TodayPage() {
  const t = todayIso();
  return <StagePreview title="Сегодня" pick={(l) => open(l.stage) && l.nextActionOwner === 'me' && !!l.nextDate && l.nextDate <= t} />;
}
export function BoardPage() {
  return <StagePreview title="Воронка" pick={(l) => open(l.stage)} />;
}
export function LeadsPage() {
  return <StagePreview title="Все лиды" pick={() => true} />;
}
export function WaitingPage() {
  return <StagePreview title="Жду ответа" pick={(l) => open(l.stage) && l.nextActionOwner === 'client'} />;
}
