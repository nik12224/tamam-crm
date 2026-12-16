import { useState, type FormEvent } from 'react';
import { LIMITS } from '../../../server/config/limits';
import type { LeadPatch, TLeadDto } from '../../../shared/api/types';
import { isCompletePhone, replacePhones } from '../../../shared/lib/phone';
import Button, { ui } from '../../../shared/ui/Button';
import Modal from '../../../shared/ui/Modal';
import PhoneField from '../../../shared/ui/PhoneField';
import { nameError } from '../newLead';
import { findDuplicate } from '../duplicates';
import { useLeads, usePatchLead } from '../queries';
import { useOpenLead } from '../useOpenLead';
import DuplicateNotice from './DuplicateNotice';
import s from './NewLeadDialog.module.scss';

/** Окно «Изменить лида»: название, город, ниша, основной номер и номер для WhatsApp. */
export default function LeadEditDialog({
  lead,
  open,
  onOpenChange,
}: {
  lead: TLeadDto;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  return (
    <Modal open={open} onOpenChange={onOpenChange} title="Изменить лида">
      {/* форма живёт внутри окна: закрыли и открыли снова, поля заполнены текущими данными */}
      <EditForm lead={lead} onDone={() => onOpenChange(false)} />
    </Modal>
  );
}

function EditForm({ lead, onDone }: { lead: TLeadDto; onDone: () => void }) {
  const patch = usePatchLead();
  const leads = useLeads();
  const { open } = useOpenLead();
  const [name, setName] = useState(lead.name);
  const [city, setCity] = useState(lead.city);
  const [niche, setNiche] = useState(lead.niche);
  const [main, setMain] = useState(lead.phones.main);
  const [waSame, setWaSame] = useState(!lead.phones.wa || lead.phones.wa === lead.phones.main);
  const [wa, setWa] = useState(lead.phones.wa);
  const [tried, setTried] = useState(false);

  const nameErr = tried ? nameError(name) : '';
  const nextWaValue = waSame ? main : wa;
  const phonesChanged = main !== lead.phones.main || nextWaValue !== lead.phones.wa;
  const found = phonesChanged
    ? findDuplicate(leads.data, replacePhones('', main, nextWaValue), lead.id)
    : undefined;
  const phonesOk = isCompletePhone(main) && (waSame || isCompletePhone(wa));

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (nameError(name) || !phonesOk) return;
    const next: LeadPatch = {};
    if (name.trim() !== lead.name) next.name = name.trim();
    if (city.trim() !== lead.city) next.city = city.trim();
    if (niche.trim() !== lead.niche) next.niche = niche.trim();
    const nextWa = waSame ? main : wa;
    if (main !== lead.phones.main || nextWa !== lead.phones.wa) {
      next.phone = replacePhones(lead.phone, main, nextWa);
    }
    if (found) next.allowDuplicate = true;
    if (Object.keys(next).length > 0) patch.mutate({ id: lead.id, patch: next });
    onDone();
  };

  return (
    <form className={s.NewLeadDialog__form} onSubmit={submit} noValidate>
      <label className={s.NewLeadDialog__field}>
        <span>Название или имя</span>
        <input
          className={ui.Button__input}
          autoFocus
          maxLength={LIMITS.NAME}
          autoComplete="off"
          aria-invalid={nameErr !== ''}
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        {nameErr && <span className={ui.Button__err}>{nameErr}</span>}
      </label>
      <div className={s.NewLeadDialog__row}>
        <label className={s.NewLeadDialog__field}>
          <span>Город</span>
          <input
            className={ui.Button__input}
            maxLength={LIMITS.SHORT}
            autoComplete="off"
            value={city}
            onChange={(e) => setCity(e.target.value)}
          />
        </label>
        <label className={s.NewLeadDialog__field}>
          <span>Ниша</span>
          <input
            className={ui.Button__input}
            maxLength={LIMITS.SHORT}
            autoComplete="off"
            value={niche}
            onChange={(e) => setNiche(e.target.value)}
          />
        </label>
      </div>
      <div className={s.NewLeadDialog__field}>
        <span>Основной номер</span>
        <PhoneField label="Основной номер" value={main} onChange={setMain} />
      </div>
      <label className={s.NewLeadDialog__check}>
        <input type="checkbox" checked={waSame} onChange={(e) => setWaSame(e.target.checked)} />
        WhatsApp на этом же номере
      </label>
      {!waSame && (
        <div className={s.NewLeadDialog__field}>
          <span>Номер WhatsApp</span>
          <PhoneField label="Номер WhatsApp" value={wa} onChange={setWa} />
        </div>
      )}
      {found && (
        <DuplicateNotice
          lead={{ id: found.id, name: found.name }}
          onOpen={(id) => {
            open(id);
            onDone();
          }}
        />
      )}
      <div className={s.NewLeadDialog__actions}>
        <Button type="button" variant="soft" onClick={onDone}>
          Отмена
        </Button>
        <Button type="submit" variant="primary">
          {found ? 'Сохранить всё равно' : 'Сохранить'}
        </Button>
      </div>
    </form>
  );
}
