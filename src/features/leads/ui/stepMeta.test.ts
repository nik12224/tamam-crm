import { describe, expect, it } from 'vitest';
import { stepIcon, stepLabel } from './stepMeta';

describe('stepLabel', () => {
  it('мой ход: тип действия', () => {
    expect(stepLabel({ nextActionOwner: 'me', nextActionType: 'demo' })).toBe('Отправить демо');
    expect(stepIcon({ nextActionOwner: 'me', nextActionType: 'call' })).toBe('phone');
  });
  it('ход клиента: всегда «Жду ответа», тип не показываем', () => {
    expect(stepLabel({ nextActionOwner: 'client', nextActionType: 'demo' })).toBe('Жду ответа');
    expect(stepIcon({ nextActionOwner: 'client', nextActionType: 'meeting' })).toBe('clock');
  });
});
