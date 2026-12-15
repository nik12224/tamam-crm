import s from './Loading.module.scss';
import { SKELETON_ROWS } from '../config/ui';

export default function Loading({ rows = SKELETON_ROWS }: { rows?: number }) {
  return (
    <div aria-busy="true" aria-label="Загрузка">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className={s.Loading__skeleton} />
      ))}
    </div>
  );
}
