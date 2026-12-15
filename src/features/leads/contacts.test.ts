import { describe, expect, it } from 'vitest';
import type { TLeadDto } from '../../shared/api/types';
import { splitPhone } from '../../server/domain/phone';
import {
  CONTACTS_MAX,
  FORMER_MAIN_LABEL,
  addContact,
  contactRows,
  contactsOf,
  makeMain,
  makeWa,
  removeContact,
} from './contacts';

const LEAD_MAIN = '79001112233';
const DIRECTOR = '79004445566';

const lead = (phone: string, extra: Record<string, unknown> = {}): TLeadDto =>
  ({ phone, phones: splitPhone(phone), extra }) as TLeadDto;

describe('contactsOf', () => {
  it('нет списка: пусто', () => expect(contactsOf(lead(''))).toEqual([]));
  it('мусор и повторы отбрасываются, номер приводится к цифрам', () => {
    const l = lead('', {
      contacts: [
        { phone: '+7 900 444-55-66', label: 'Директор' },
        { phone: DIRECTOR, label: 'Дубль' },
        { phone: '', label: 'Пустой' },
        { phone: DIRECTOR + '1', label: 5 },
        null,
      ],
    });
    expect(contactsOf(l)).toEqual([{ phone: DIRECTOR, label: 'Директор' }]);
  });
});

describe('makeMain', () => {
  const l = lead('+7 900 111-22-33', {
    contacts: [{ phone: DIRECTOR, label: 'Директор' }],
  });
  const patch = makeMain(l, DIRECTOR);

  it('директор становится основным, WhatsApp едет за ним, раз был на том же номере', () => {
    expect(patch.phone).toBe('+7 900 444-55-66');
  });
  it('прежний основной остаётся в списке и не теряется', () => {
    expect(patch.extra.contacts).toContainEqual({ phone: LEAD_MAIN, label: FORMER_MAIN_LABEL });
    expect(patch.extra.contacts).toContainEqual({ phone: DIRECTOR, label: 'Директор' });
  });
  it('отдельный WhatsApp остаётся как был', () => {
    const own = lead('+7 900 111-22-33 (WA +7 900 777-88-99)', {
      contacts: [{ phone: DIRECTOR, label: 'Директор' }],
    });
    expect(makeMain(own, DIRECTOR).phone).toBe('+7 900 444-55-66 (WA +7 900 777-88-99)');
  });
  it('приписка в поле телефона не стирается', () => {
    const note = lead('+7 900 111-22-33 звонить после 18:00');
    expect(makeMain(note, DIRECTOR).phone).toBe('+7 900 444-55-66 звонить после 18:00');
  });
  it('повторное назначение того же номера ничего не ломает', () => {
    const again = makeMain(lead(patch.phone, patch.extra), DIRECTOR);
    expect(again.phone).toBe('+7 900 444-55-66');
    expect(again.extra.contacts).toHaveLength(2);
  });
});

describe('makeWa', () => {
  it('меняет только номер WhatsApp', () => {
    expect(makeWa(lead('+7 900 111-22-33'), DIRECTOR).phone).toBe(
      '+7 900 111-22-33 (WA +7 900 444-55-66)',
    );
  });
});

describe('addContact', () => {
  it('добавляет номер с подписью', () => {
    const patch = addContact(lead('+7 900 111-22-33'), DIRECTOR, '  Менеджер ');
    expect(patch?.extra.contacts).toEqual([{ phone: DIRECTOR, label: 'Менеджер' }]);
  });
  it('тот же номер обновляет подпись, а не дублирует', () => {
    const l = lead('', { contacts: [{ phone: DIRECTOR, label: 'Старая' }] });
    expect(addContact(l, DIRECTOR, 'Новая')?.extra.contacts).toEqual([
      { phone: DIRECTOR, label: 'Новая' },
    ]);
  });
  it('лишнее сверх лимита не принимает', () => {
    const many = Array.from({ length: CONTACTS_MAX }, (_, i) => ({
      phone: `7900000000${i}`,
      label: 'x',
    }));
    expect(addContact(lead('', { contacts: many }), DIRECTOR, 'ещё')).toBeNull();
  });
});

describe('removeContact', () => {
  const l = lead('+7 900 111-22-33 (WA +7 900 777-88-99)', {
    contacts: [{ phone: DIRECTOR, label: 'Директор' }],
  });
  it('убирает обычный номер', () => {
    expect(removeContact(l, DIRECTOR)?.extra.contacts).toEqual([]);
  });
  it('основной и WhatsApp убрать нельзя', () => {
    expect(removeContact(l, LEAD_MAIN)).toBeNull();
    expect(removeContact(l, '79007778899')).toBeNull();
  });
});

describe('contactRows', () => {
  it('основной, WhatsApp и дополнительные без повторов, с подписями', () => {
    const l = lead('+7 900 111-22-33 (WA +7 900 777-88-99)', {
      contacts: [
        { phone: DIRECTOR, label: 'Директор' },
        { phone: LEAD_MAIN, label: 'Личный' },
      ],
    });
    expect(contactRows(l)).toEqual([
      { phone: LEAD_MAIN, label: 'Личный', isMain: true, isWa: false },
      { phone: '79007778899', label: '', isMain: false, isWa: true },
      { phone: DIRECTOR, label: 'Директор', isMain: false, isWa: false },
    ]);
  });
});
