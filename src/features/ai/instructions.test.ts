import { describe, expect, it } from 'vitest';
import { AI_PRESETS } from '../../server/config/ai';
import { accessTitle, agentPrompt, mcpLink } from './instructions';

describe('instructions', () => {
  it('название уровня доступа по набору прав', () => {
    expect(accessTitle(AI_PRESETS.helper)).toBe('Помощник');
    expect(accessTitle(['read'])).toBe('Только смотреть');
    expect(accessTitle(['read', 'edit'])).toBe('смотрит лидов и проекты, правит данные');
  });
  it('текст для нейросети содержит только разрешённое и не содержит длинных тире', () => {
    const t = agentPrompt({
      origin: 'https://crm.test',
      token: 'tcrm_abc',
      permissions: ['read', 'note'],
    });
    expect(t).toContain('https://crm.test');
    expect(t).toContain('Bearer');
    expect(t).toContain('suggest-next-step');
    expect(t).toContain('/api/ai/profile');
    expect(t).toContain('source');
    expect(t).not.toContain('/stage');
    expect(t).not.toMatch(/[—–]/);
    expect(mcpLink('https://crm.test', 'tcrm_abc')).toBe('https://crm.test/mcp/tcrm_abc');
  });
});
