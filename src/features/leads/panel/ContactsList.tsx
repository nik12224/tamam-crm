import { useState } from 'react';
import type { TLeadDto } from '../../../shared/api/types';
import { formatPhone, isCompletePhone } from '../../../shared/lib/phone';
import Button, { ui } from '../../../shared/ui/Button';
import Icon from '../../../shared/ui/Icon';
import PhoneField from '../../../shared/ui/PhoneField';
import { toast } from '../../../shared/ui/toast';
import {
  CONTACT_LABEL_MAX,
  addContact,
  contactRows,
  makeMain,
  makeWa,
  removeContact,
  type IContactsPatch,
} from '../contacts';
import CopyButton from '../ui/CopyButton';
import s from './LeadPanel.module.scss';

/**
 * Все номера лида: основной, WhatsApp и другие (директор, менеджер). На любом номере кнопка
 * «Основной»: прежний основной остаётся в списке и не теряется.
 */
export default function ContactsList({
  lead,
  onSave,
}: {
  lead: TLeadDto;
  onSave: (patch: IContactsPatch) => void;
}) {
  const rows = contactRows(lead);
  const [adding, setAdding] = useState(false);
  const [label, setLabel] = useState('');
  const [phone, setPhone] = useState('');
  const ok = phone !== '' && isCompletePhone(phone);

  const add = () => {
    const patch = addContact(lead, phone, label);
    if (!patch) return toast.show('Номеров уже слишком много, уберите лишние.');
    onSave(patch);
    setLabel('');
    setPhone('');
    setAdding(false);
  };

  return (
    <div className={s.LeadPanel__numbers}>
      {rows.length > 1 && (
        <ul className={s.LeadPanel__numberList} aria-label="Номера лида">
          {rows.map((r) => (
            <li key={r.phone} className={s.LeadPanel__number}>
              <div className={s.LeadPanel__numberText}>
                <strong>{formatPhone(r.phone)}</strong>
                <span>
                  {[r.label, r.isMain && 'основной', r.isWa && 'WhatsApp']
                    .filter(Boolean)
                    .join(' · ') || 'без подписи'}
                </span>
              </div>
              <div className={s.LeadPanel__numberBtns}>
                {!r.isMain && (
                  <Button
                    size="sm"
                    variant="soft"
                    onClick={() => {
                      onSave(makeMain(lead, r.phone));
                      toast.show(`Основной номер: ${formatPhone(r.phone)}`);
                    }}
                  >
                    Основной
                  </Button>
                )}
                {!r.isWa && (
                  <Button size="sm" variant="soft" onClick={() => onSave(makeWa(lead, r.phone))}>
                    WhatsApp
                  </Button>
                )}
                <CopyButton
                  text={formatPhone(r.phone)}
                  title="Скопировать номер"
                  done="Скопировано"
                />
                {!r.isMain && !r.isWa && (
                  <Button
                    size="sm"
                    icon
                    variant="soft"
                    aria-label={`Убрать номер ${formatPhone(r.phone)}`}
                    onClick={() => {
                      const patch = removeContact(lead, r.phone);
                      if (patch) onSave(patch);
                    }}
                  >
                    <Icon name="close" size={14} />
                  </Button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
      {adding ? (
        <div className={s.LeadPanel__addField}>
          <input
            className={ui.Button__input}
            placeholder="Чей номер: директор, менеджер…"
            aria-label="Чей номер"
            maxLength={CONTACT_LABEL_MAX}
            value={label}
            onChange={(e) => setLabel(e.target.value)}
          />
          <PhoneField
            label="Дополнительный номер"
            value={phone}
            onChange={setPhone}
            onEnter={add}
          />
          <div className={s.LeadPanel__row2}>
            <Button size="sm" variant="soft" onClick={() => setAdding(false)}>
              Отмена
            </Button>
            <Button size="sm" variant="primary" disabled={!ok} onClick={add}>
              Добавить номер
            </Button>
          </div>
        </div>
      ) : (
        <Button size="sm" variant="soft" onClick={() => setAdding(true)}>
          <Icon name="plus" size={14} />
          Ещё номер (директор, менеджер)
        </Button>
      )}
    </div>
  );
}
