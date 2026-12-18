import { describe, expect, it, vi } from 'vitest';
import { holdLive, isLiveHeld, onLiveReleased } from './hold';

describe('пауза живого обновления', () => {
  it('держится, пока не снята последняя пауза, и зовёт подписчика один раз', () => {
    const f = vi.fn();
    const off = onLiveReleased(f);
    const r1 = holdLive();
    const r2 = holdLive();
    expect(isLiveHeld()).toBe(true);
    r1();
    r1();
    expect(isLiveHeld()).toBe(true);
    expect(f).not.toHaveBeenCalled();
    r2();
    expect(isLiveHeld()).toBe(false);
    expect(f).toHaveBeenCalledTimes(1);
    off();
  });
});
