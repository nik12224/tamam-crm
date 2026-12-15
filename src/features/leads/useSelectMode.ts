import { useCallback, useMemo, useState } from 'react';
import { useSelection } from './useSelection';

/** Режим «Выбрать»: галочки показываются только пока он включён, выход снимает выбор. */
export function useSelectMode() {
  const sel = useSelection();
  const [selecting, setSelecting] = useState(false);
  const { clear } = sel;
  const toggleSelecting = useCallback(() => {
    if (selecting) clear();
    setSelecting(!selecting);
  }, [selecting, clear]);
  return useMemo(() => ({ ...sel, selecting, toggleSelecting }), [sel, selecting, toggleSelecting]);
}
