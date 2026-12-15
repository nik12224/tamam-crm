import { PointerSensor } from '@dnd-kit/core';

/**
 * Перетаскивание мышью по событиям указателя, но только для мыши. Палец сюда не попадает:
 * его ведёт TouchSensor с долгим нажатием, иначе свайп по колонкам «берёт» карточку.
 */
export default class MousePointerSensor extends PointerSensor {
  static override activators = [
    {
      eventName: 'onPointerDown' as const,
      handler: ({ nativeEvent }: { nativeEvent: PointerEvent }) =>
        nativeEvent.isPrimary && nativeEvent.button === 0 && nativeEvent.pointerType === 'mouse',
    },
  ];
}
