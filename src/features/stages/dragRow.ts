import type { PointerEvent } from 'react';

/**
 * Перетаскивание строки за ручку мышью или пальцем. Строка едет за указателем, соседи
 * расступаются, порядок меняется, когда отпустили. Первая и последняя строка стоят на месте.
 */
export function dragRow(e: PointerEvent<HTMLElement>, onDrop: (by: number) => void): void {
  const handle = e.currentTarget;
  const row = handle.closest<HTMLElement>('[data-row]');
  const list = row?.parentElement;
  if (!row || !list || e.button !== 0) return;
  const rows = [...list.children] as HTMLElement[];
  const from = rows.indexOf(row);
  const boxes = rows.map((r) => r.getBoundingClientRect());
  const { top, height } = boxes[from]!;
  const startY = e.clientY;
  let to = from;

  const move = (ev: globalThis.PointerEvent) => {
    const dy = ev.clientY - startY;
    const middle = top + height / 2 + dy;
    row.style.transform = `translateY(${dy}px)`;
    to = from;
    for (let k = 1; k < rows.length - 1; k += 1) {
      const center = boxes[k]!.top + boxes[k]!.height / 2;
      if (k < from && middle < center) {
        to = k;
        break;
      }
      if (k > from && middle > center) to = k;
    }
    rows.forEach((r, k) => {
      if (k === from) return;
      const by = k > from && k <= to ? -height : k < from && k >= to ? height : 0;
      r.style.transform = by ? `translateY(${by}px)` : '';
    });
  };
  const end = (ev: globalThis.PointerEvent) => {
    handle.removeEventListener('pointermove', move);
    handle.removeEventListener('pointerup', end);
    handle.removeEventListener('pointercancel', end);
    delete list.dataset.dragging;
    delete row.dataset.drag;
    for (const r of rows) r.style.transform = '';
    if (ev.type === 'pointerup' && to !== from) onDrop(to - from);
  };

  handle.setPointerCapture(e.pointerId);
  list.dataset.dragging = 'true';
  row.dataset.drag = 'true';
  handle.addEventListener('pointermove', move);
  handle.addEventListener('pointerup', end);
  handle.addEventListener('pointercancel', end);
}
