import { describe, expect, it } from 'vitest';
import { findByKeys, leadPhoneKeys, phoneKey, phoneKeys } from './phoneKey';

describe('phoneKey', () => {
  it('+7 и 8 дают один номер, как и номер без кода', () => {
    const a = phoneKey('+7 900 000-00-12');
    expect(a).toBe('79000000012');
    expect(phoneKey('8 (900) 000-00-12')).toBe(a);
    expect(phoneKey('9000000012')).toBe(a);
    expect(phoneKey('7-900-000-00-12')).toBe(a);
  });
  it('Азербайджан: +994 и местный 0', () => {
    expect(phoneKey('+994 50 123 45 67')).toBe('994501234567');
    expect(phoneKey('050 123 45 67')).toBe('994501234567');
  });
  it('короткое и бесплатное 8-800 не номер для сравнения', () => {
    expect(phoneKey('12345')).toBeNull();
    expect(phoneKey('8 800 555-35-35')).toBeNull();
  });
});

describe('phoneKeys и поиск', () => {
  it('достаёт основной номер и WhatsApp без повторов', () => {
    expect(phoneKeys('+7 900 000-00-12 (WA +7 911 111-11-11) директор')).toEqual([
      '79000000012',
      '79111111111',
    ]);
    expect(phoneKeys('+7 900 000-00-12 (WA 8 900 000 00 12)')).toEqual(['79000000012']);
  });
  it('учитывает дополнительные контакты', () => {
    const lead = {
      id: 'a',
      phone: '',
      extra: { contacts: [{ phone: '89000000012', label: 'директор' }, null, { phone: 5 }] },
    };
    expect(leadPhoneKeys(lead)).toEqual(['79000000012']);
  });
  it('findByKeys пропускает сам лид', () => {
    const leads = [
      { id: 'a', phone: '+7 900 000-00-12', extra: {} },
      { id: 'b', phone: '', extra: {} },
    ];
    expect(findByKeys(leads, ['79000000012'])?.id).toBe('a');
    expect(findByKeys(leads, ['79000000012'], 'a')).toBeUndefined();
    expect(findByKeys(leads, [])).toBeUndefined();
  });
});
