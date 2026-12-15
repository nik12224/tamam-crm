import { isOpen } from '../features/leads/step';
import StagePreview from './StagePreview';

/** Воронка: заготовка до среза 3б. */
export default function BoardPage() {
  return <StagePreview title="Воронка" pick={isOpen} />;
}
