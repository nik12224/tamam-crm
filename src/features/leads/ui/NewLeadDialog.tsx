import { useState, type FormEvent } from 'react';
import { LIMITS } from '../../../server/config/limits';
import { composePhone, isCompletePhone } from '../../../shared/lib/phone';
import Button, { ui } from '../../../shared/ui/Button';
import Modal from '../../../shared/ui/Modal';
import PhoneField from '../../../shared/ui/PhoneField';
import { toast } from '../../../shared/ui/toast';
import { nameError } from '../newLead';
import { duplicateOf, findDuplicate, type IDuplicateRef } from '../duplicates';
import { useCreateLead, useLeads } from '../queries';
import { useNewLead } from '../useNewLead';
import DuplicateNotice from './DuplicateNotice';
import { emptyDraft } from './stepDraft';
import StepEditor from './StepEditor';
import s from './NewLeadDialog.module.scss';

/** Окно «Новый лид»: название, телефон с кодом страны, WhatsApp, город, ниша и первый шаг. */
export default function NewLeadDialog() {
  const { isOpen, closeNew, finish } = useNewLead();
  return (
    <Modal open={isOpen} onOpenChange={(o) => !o && closeNew()} title="Новый лид">
      {/* форма живёт внутри окна: закрыли и открыли снова, поля пустые */}
      <NewLeadForm onCancel={closeNew} onCreated={finish} />
    </Modal>
  );
}

function NewLeadForm({
  onCancel,
  onCreated,
}: {
  onCancel: () => void;
  onCreated: (id: string) => void;
}) {
  const create = useCreateLead();
  const leads = useLeads();
  const [serverDup, setServerDup] = useState<IDuplicateRef | null>(null);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [waSame, setWaSame] = useState(true);
  const [wa, setWa] = useState('');
  const [city, setCity] = useState('');
  const [niche, setNiche] = useState('');
  const [withStep, setWithStep] = useState(true);
  const [step, setStep] = useState(emptyDraft());
  const [tried, setTried] = useState(false);

  const nameErr = tried ? nameError(name) : '';
  const waValue = waSame ? phone : wa;
  const phoneText = composePhone(phone, waValue);
  const localDup = findDuplicate(leads.data, phoneText);
  const dup: IDuplicateRef | null = localDup ? { id: localDup.id, name: localDup.name } : serverDup;
  const invalid = nameError(name) !== '' || !isCompletePhone(phone) || !isCompletePhone(waValue);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (invalid) {
      toast.show('Проверьте поля: название и номера телефонов');
      return;
    }
    create.mutate(
      {
        name: name.trim(),
        phone: phoneText,
        ...(dup ? { allowDuplicate: true } : {}),
        city: city.trim(),
        niche: niche.trim(),
        stage: 'new',
        ...(withStep
          ? {
              next: step.text.trim(),
              nextDate: step.date,
              nextTime: step.time,
              nextActionType: step.type,
              nextActionOwner: step.owner,
            }
          : {}),
      },
      {
        onSuccess: (lead) => onCreated(lead.id),
        onError: (err) => setServerDup(duplicateOf(err)),
      },
    );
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
          placeholder="Например, Кофейня «Зерно»"
          aria-invalid={nameErr !== ''}
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        {nameErr && <span className={ui.Button__err}>{nameErr}</span>}
      </label>

      <div className={s.NewLeadDialog__field}>
        <span>Телефон</span>
        <PhoneField
          label="Телефон"
          value={phone}
          onChange={(v) => {
            setPhone(v);
            setServerDup(null);
          }}
        />
      </div>

      {dup && <DuplicateNotice lead={dup} onOpen={onCreated} />}

      <label className={s.NewLeadDialog__check}>
        <input type="checkbox" checked={waSame} onChange={(e) => setWaSame(e.target.checked)} />
        WhatsApp на этом же номере
      </label>
      {!waSame && (
        <div className={s.NewLeadDialog__field}>
          <span>WhatsApp</span>
          <PhoneField label="Номер WhatsApp" value={wa} onChange={setWa} />
        </div>
      )}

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

      <label className={s.NewLeadDialog__check}>
        <input type="checkbox" checked={withStep} onChange={(e) => setWithStep(e.target.checked)} />
        Сразу задать следующий шаг
      </label>
      {withStep && <StepEditor value={step} onChange={setStep} />}

      <div className={s.NewLeadDialog__actions}>
        <Button type="button" variant="soft" onClick={onCancel}>
          Отмена
        </Button>
        <Button type="submit" variant="primary" disabled={create.isPending}>
          {create.isPending ? 'Создаю…' : dup ? 'Создать всё равно' : 'Создать лид'}
        </Button>
      </div>
    </form>
  );
}
