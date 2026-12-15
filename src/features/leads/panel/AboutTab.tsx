import * as Accordion from '@radix-ui/react-accordion';
import { useState } from 'react';
import type { TLeadDto, LeadPatch } from '../../../shared/api/types';
import { formatPhone, isCompletePhone, replacePhones } from '../../../shared/lib/phone';
import { linkInfo, safeHref } from '../../../shared/lib/links';
import Button, { ui } from '../../../shared/ui/Button';
import Icon from '../../../shared/ui/Icon';
import ContactsList from './ContactsList';
import PhoneField from '../../../shared/ui/PhoneField';
import { toast } from '../../../shared/ui/toast';
import { usePatchLead } from '../queries';
import CopyButton from '../ui/CopyButton';
import InlineField from './InlineField';
import s from './LeadPanel.module.scss';
import { CUSTOM_FIELD_KEY_MAX, CUSTOM_FIELD_VALUE_MAX } from '../../..//shared/config/ui';

interface ICustom {
  k: string;
  v: string;
}
const customOf = (l: TLeadDto): ICustom[] => {
  const raw = l.extra.fields;
  if (!Array.isArray(raw)) return [];
  return raw.filter(
    (x): x is ICustom =>
      !!x &&
      typeof x === 'object' &&
      typeof (x as ICustom).k === 'string' &&
      typeof (x as ICustom).v === 'string',
  );
};
const str = (v: unknown): string => (typeof v === 'string' ? v : '');

function PhoneEdit({ lead, onSave }: { lead: TLeadDto; onSave: (phone: string) => void }) {
  const [editing, setEditing] = useState(false);
  const [main, setMain] = useState(lead.phones.main);
  const [wa, setWa] = useState(lead.phones.wa);
  const complete = isCompletePhone;
  if (!editing) {
    return (
      <>
        <div className={s.LeadPanel__field}>
          <span className={s.LeadPanel__fkey}>Телефон</span>
          <span className={s.LeadPanel__fvalRow}>
            <button
              type="button"
              className={`${s.LeadPanel__fval} ${lead.phones.main ? '' : s.LeadPanel__fempty}`}
              onClick={() => {
                setMain(lead.phones.main);
                setWa(lead.phones.wa);
                setEditing(true);
              }}
            >
              {formatPhone(lead.phones.main) || 'Добавить'}
            </button>
            <CopyButton
              text={formatPhone(lead.phones.main)}
              title="Скопировать как есть"
              done="Номер скопирован"
            />
          </span>
        </div>
        <div className={s.LeadPanel__field}>
          <span className={s.LeadPanel__fkey}>WhatsApp</span>
          <span className={s.LeadPanel__fvalRow}>
            <span className={s.LeadPanel__fval}>{formatPhone(lead.phones.wa) || 'не указан'}</span>
            <CopyButton
              text={lead.phones.wa}
              title="Скопировать для WhatsApp, только цифры"
              done="Номер для WhatsApp скопирован"
            />
          </span>
        </div>
      </>
    );
  }
  const ok = complete(main) && complete(wa);
  return (
    <div className={s.LeadPanel__phoneEdit}>
      <span className={s.LeadPanel__fkey}>Телефон</span>
      <PhoneField label="Основной телефон" value={main} onChange={setMain} autoFocus />
      <span className={s.LeadPanel__fkey}>WhatsApp</span>
      <PhoneField label="Телефон WhatsApp" value={wa} onChange={setWa} />
      <div className={s.LeadPanel__row2}>
        <Button size="sm" variant="soft" onClick={() => setEditing(false)}>
          Отмена
        </Button>
        <Button
          size="sm"
          variant="primary"
          disabled={!ok}
          onClick={() => {
            setEditing(false);
            onSave(replacePhones(lead.phone, main, wa || main));
          }}
        >
          Сохранить
        </Button>
      </div>
    </div>
  );
}

function Section({
  value,
  title,
  hint,
  children,
}: {
  value: string;
  title: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <Accordion.Item value={value} className={s.LeadPanel__acc}>
      <Accordion.Header>
        <Accordion.Trigger className={s.LeadPanel__accTrigger}>
          <Icon name="down" size={15} />
          <span>{title}</span>
          {hint && <small>{hint}</small>}
        </Accordion.Trigger>
      </Accordion.Header>
      <Accordion.Content className={s.LeadPanel__accContent}>{children}</Accordion.Content>
    </Accordion.Item>
  );
}

export default function AboutTab({ lead }: { lead: TLeadDto }) {
  const patch = usePatchLead();
  const save = (p: LeadPatch) => patch.mutate({ id: lead.id, patch: p });
  const custom = customOf(lead);
  const [newLink, setNewLink] = useState('');
  const [fk, setFk] = useState('');
  const [fv, setFv] = useState('');
  const [adding, setAdding] = useState(false);

  const addLink = () => {
    const v = newLink.trim();
    if (!v) return;
    if (!safeHref(v)) return toast.show('Нужна ссылка вида https://...');
    if (lead.links.includes(v)) return setNewLink('');
    save({ links: [...lead.links, v] });
    setNewLink('');
  };
  const addField = () => {
    if (!fk.trim() || !fv.trim()) return;
    save({
      extra: {
        fields: [
          ...custom,
          {
            k: fk.trim().slice(0, CUSTOM_FIELD_KEY_MAX),
            v: fv.trim().slice(0, CUSTOM_FIELD_VALUE_MAX),
          },
        ],
      },
    });
    setFk('');
    setFv('');
    setAdding(false);
  };

  return (
    <Accordion.Root
      type="multiple"
      defaultValue={['contacts', 'pains']}
      className={s.LeadPanel__accRoot}
    >
      <Section value="contacts" title="Контакты">
        <PhoneEdit lead={lead} onSave={(phone) => save({ phone })} />
        <ContactsList lead={lead} onSave={save} />
        <InlineField
          label="Город"
          value={lead.city}
          maxLength={100}
          onSave={(city) => save({ city })}
        />
        <InlineField
          label="Ниша"
          value={lead.niche}
          maxLength={100}
          onSave={(niche) => save({ niche })}
        />
        <InlineField
          label="Источник"
          value={str(lead.extra.source)}
          maxLength={100}
          onSave={(v) => save({ extra: { source: v || null } })}
        />
        <InlineField label="ЛПР" value={lead.decided} onSave={(decided) => save({ decided })} />
        {custom.map((c, i) => (
          <div key={`${c.k}-${i}`} className={s.LeadPanel__field}>
            <span className={s.LeadPanel__fkey}>{c.k}</span>
            <span className={s.LeadPanel__fvalRow}>
              <span className={s.LeadPanel__fval}>{c.v}</span>
              <Button
                size="sm"
                icon
                variant="soft"
                aria-label={`Убрать поле ${c.k}`}
                onClick={() => save({ extra: { fields: custom.filter((_, j) => j !== i) } })}
              >
                <Icon name="close" size={14} />
              </Button>
            </span>
          </div>
        ))}
        {adding ? (
          <div className={s.LeadPanel__addField}>
            <input
              className={ui.Button__input}
              placeholder="Название: ВКонтакте, почта…"
              aria-label="Название поля"
              maxLength={40}
              value={fk}
              onChange={(e) => setFk(e.target.value)}
            />
            <input
              className={ui.Button__input}
              placeholder="Значение"
              aria-label="Значение поля"
              maxLength={200}
              value={fv}
              onChange={(e) => setFv(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && addField()}
            />
            <div className={s.LeadPanel__row2}>
              <Button size="sm" variant="soft" onClick={() => setAdding(false)}>
                Отмена
              </Button>
              <Button
                size="sm"
                variant="primary"
                disabled={!fk.trim() || !fv.trim()}
                onClick={addField}
              >
                Добавить
              </Button>
            </div>
          </div>
        ) : (
          <Button size="sm" variant="soft" onClick={() => setAdding(true)}>
            <Icon name="plus" size={14} />
            Добавить поле
          </Button>
        )}
      </Section>

      <Section value="pains" title="Боли и задача">
        <InlineField
          label="Боли"
          value={lead.pains}
          multiline
          maxLength={5000}
          placeholder="Что болит у клиента"
          onSave={(pains) => save({ pains })}
        />
      </Section>

      <Section
        value="offer"
        title="Предложение и сумма"
        hint={[lead.offer, lead.amount].filter(Boolean).join(' · ')}
      >
        <InlineField
          label="Предложение"
          value={lead.offer}
          maxLength={2000}
          onSave={(offer) => save({ offer })}
        />
        <InlineField
          label="Сумма"
          value={lead.amount}
          maxLength={100}
          onSave={(amount) => save({ amount })}
        />
      </Section>

      <Section
        value="links"
        title="Ссылки"
        hint={lead.links.length ? `${lead.links.length} ссылок` : ''}
      >
        <div className={s.LeadPanel__chips}>
          {lead.links.map((l) => {
            const i = linkInfo(l);
            return (
              <span key={l} className={s.LeadPanel__linkChip}>
                {i.href ? (
                  <a href={i.href} target="_blank" rel="noopener noreferrer">
                    {i.label}
                    <Icon name="external" size={12} />
                  </a>
                ) : (
                  <span title="Ссылка небезопасна, не открывается">{i.label}</span>
                )}
                <CopyButton text={l} title="Скопировать ссылку" done="Ссылка скопирована" />
                <button
                  type="button"
                  aria-label={`Убрать ссылку ${i.label}`}
                  onClick={() => save({ links: lead.links.filter((x) => x !== l) })}
                >
                  <Icon name="close" size={12} />
                </button>
              </span>
            );
          })}
        </div>
        <div className={s.LeadPanel__addLink}>
          <input
            className={ui.Button__input}
            placeholder="https://..."
            aria-label="Новая ссылка"
            maxLength={500}
            value={newLink}
            onChange={(e) => setNewLink(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && addLink()}
          />
          <Button size="sm" variant="soft" onClick={addLink} disabled={!newLink.trim()}>
            Добавить
          </Button>
        </div>
      </Section>
    </Accordion.Root>
  );
}
