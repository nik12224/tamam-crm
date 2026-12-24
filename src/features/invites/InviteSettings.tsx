import { useState } from 'react';
import { INVITE } from '../../server/config/invite';
import Button, { ui } from '../../shared/ui/Button';
import s from '../auth/ui/AuthForms.module.scss';
import { useMe } from '../auth/queries';
import { copyText } from '../leads/ui/copyText';
import {
  useCreateInvite,
  useDisableInvite,
  useInvites,
  usePeople,
  useResetLink,
  useSetPersonDisabled,
  type IInvite,
  type IPerson,
} from './queries';
import a from './Invites.module.scss';

const date = (ms: number) => new Date(ms).toLocaleDateString('ru-RU');
const inviteUrl = (code: string) => `${location.origin}/join/${code}`;
const resetUrl = (token: string) => `${location.origin}/reset/${token}`;

function inviteState(i: IInvite, now: number): { open: boolean; text: string } {
  const used = `Занято ${i.used} из ${i.maxUses}`;
  if (i.disabled) return { open: false, text: `${used}. Выключена.` };
  if (i.expires <= now) return { open: false, text: `${used}. Срок вышел ${date(i.expires)}.` };
  if (i.used >= i.maxUses) return { open: false, text: `${used}. Мест больше нет.` };
  return { open: true, text: `${used}. Работает до ${date(i.expires)}.` };
}

const int = (v: string, max: number): number | null => {
  const n = Number(v);
  return Number.isInteger(n) && n >= 1 && n <= max ? n : null;
};

function InviteRow({ invite }: { invite: IInvite }) {
  const disable = useDisableInvite();
  const [sure, setSure] = useState(false);
  const state = inviteState(invite, Date.now());
  const url = inviteUrl(invite.code);
  return (
    <div className={`${a.Invites__row} ${state.open ? '' : a.Invites__row_off}`}>
      <div className={a.Invites__main}>
        {invite.note && <b>{invite.note}</b>}
        <span className={a.Invites__link} title={url}>
          {url}
        </span>
        <small>{state.text}</small>
      </div>
      {state.open && (
        <div className={a.Invites__actions}>
          {sure ? (
            <>
              <Button size="sm" onClick={() => setSure(false)}>
                Нет
              </Button>
              <Button
                size="sm"
                variant="danger"
                loading={disable.isPending}
                onClick={() => disable.mutate(invite.id, { onSettled: () => setSure(false) })}
              >
                Да, выключить
              </Button>
            </>
          ) : (
            <>
              <Button
                size="sm"
                variant="primary"
                onClick={() => copyText(url, 'Ссылка скопирована')}
              >
                Скопировать
              </Button>
              <Button size="sm" variant="danger" onClick={() => setSure(true)}>
                Выключить
              </Button>
            </>
          )}
        </div>
      )}
    </div>
  );
}

function PersonRow({ person }: { person: IPerson }) {
  const set = useSetPersonDisabled();
  const reset = useResetLink();
  const [sure, setSure] = useState(false);
  /** Ссылка сброса пароля: видна только сейчас, после обновления страницы её уже не показать. */
  const [link, setLink] = useState('');
  const digits = person.whatsapp.replace(/\D/g, '');
  const makeLink = () =>
    reset.mutate(person.id, {
      onSuccess: (r) => {
        const url = resetUrl(r.token);
        setLink(url);
        void copyText(url, 'Ссылка для сброса пароля скопирована');
      },
    });
  return (
    <div className={`${a.Invites__row} ${person.disabled ? a.Invites__row_off : ''}`}>
      <div className={a.Invites__main}>
        <span>
          <b>{person.name || person.login}</b>{' '}
          <span className={s.AuthForms__text}>{person.login}</span>
        </span>
        <div className={a.Invites__contacts}>
          {person.email && <a href={`mailto:${person.email}`}>{person.email}</a>}
          {person.telegram && (
            <a href={`https://t.me/${person.telegram}`} target="_blank" rel="noopener noreferrer">
              Telegram: @{person.telegram}
            </a>
          )}
          {person.instagram && (
            <a
              href={`https://instagram.com/${person.instagram}`}
              target="_blank"
              rel="noopener noreferrer"
            >
              Instagram: @{person.instagram}
            </a>
          )}
          {digits && (
            <a href={`https://wa.me/${digits}`} target="_blank" rel="noopener noreferrer">
              WhatsApp: {person.whatsapp}
            </a>
          )}
        </div>
        <small>
          {person.disabled ? 'Вход закрыт. ' : ''}
          {person.byInvite ? 'Зарегистрировался' : 'Добавлен'} {date(person.created)}
          {person.invite ? `, ссылка «${person.invite}»` : ''}
        </small>
      </div>
      <div className={a.Invites__actions}>
        {person.disabled ? (
          <Button
            size="sm"
            loading={set.isPending}
            onClick={() => set.mutate({ id: person.id, disabled: false })}
          >
            Открыть вход
          </Button>
        ) : sure ? (
          <>
            <Button size="sm" onClick={() => setSure(false)}>
              Нет
            </Button>
            <Button
              size="sm"
              variant="danger"
              loading={set.isPending}
              onClick={() =>
                set.mutate({ id: person.id, disabled: true }, { onSettled: () => setSure(false) })
              }
            >
              Да, закрыть
            </Button>
          </>
        ) : (
          <>
            <Button size="sm" loading={reset.isPending} onClick={makeLink}>
              Сбросить пароль
            </Button>
            <Button size="sm" variant="danger" onClick={() => setSure(true)}>
              Закрыть вход
            </Button>
          </>
        )}
      </div>
      {link && !person.disabled && (
        <div className={a.Invites__reset} role="status">
          <span className={a.Invites__link} title={link}>
            {link}
          </span>
          <small>
            Отправьте эту ссылку человеку. Она работает сутки и один раз: по ней он сам задаст новый
            пароль. Пока он этого не сделал, старый пароль действует.
          </small>
          <div className={a.Invites__actions}>
            <Button
              size="sm"
              variant="primary"
              onClick={() => copyText(link, 'Ссылка скопирована')}
            >
              Скопировать ссылку
            </Button>
            <Button size="sm" onClick={() => setLink('')}>
              Скрыть
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

/** «Приглашения» и «Люди в CRM»: видит только владелец CRM. */
export default function InviteSettings() {
  const me = useMe();
  const owner = me.data?.owner === true;
  return owner ? <InviteCards /> : null;
}

function InviteCards() {
  const invites = useInvites();
  const people = usePeople();
  const create = useCreateInvite();
  const [uses, setUses] = useState(String(INVITE.USES_DEFAULT));
  const [days, setDays] = useState(String(INVITE.DAYS_DEFAULT));
  const [note, setNote] = useState('');
  const maxUses = int(uses, INVITE.USES_MAX);
  const daysNum = int(days, INVITE.DAYS_MAX);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (maxUses === null || daysNum === null) return;
    create.mutate(
      { note: note.trim(), maxUses, days: daysNum },
      {
        onSuccess: (item) => {
          setNote('');
          void copyText(inviteUrl(item.code), 'Ссылка создана и скопирована');
        },
      },
    );
  };

  const list = people.data ?? [];
  return (
    <>
      <section className={s.AuthForms__card} aria-labelledby="invite-title">
        <h2 id="invite-title" className={s.AuthForms__title}>
          Приглашения
        </h2>
        <p className={s.AuthForms__text}>
          Создайте ссылку и отправьте её людям. Каждый сам придумает логин и пароль и получит свою
          пустую CRM. Ваших лидов они не видят. Без ссылки зарегистрироваться нельзя.
        </p>
        <form className={a.Invites__form} onSubmit={submit}>
          <label className={`${s.AuthForms__field} ${a.Invites__num}`}>
            <span>Сколько человек</span>
            <input
              type="number"
              inputMode="numeric"
              min={1}
              max={INVITE.USES_MAX}
              className={ui.Button__input}
              value={uses}
              onChange={(e) => setUses(e.target.value)}
              aria-invalid={maxUses === null}
            />
          </label>
          <label className={`${s.AuthForms__field} ${a.Invites__num}`}>
            <span>Сколько дней</span>
            <input
              type="number"
              inputMode="numeric"
              min={1}
              max={INVITE.DAYS_MAX}
              className={ui.Button__input}
              value={days}
              onChange={(e) => setDays(e.target.value)}
              aria-invalid={daysNum === null}
            />
          </label>
          <label className={`${s.AuthForms__field} ${a.Invites__note}`}>
            <span>Подпись для себя (по желанию)</span>
            <input
              type="text"
              maxLength={INVITE.NOTE_MAX}
              className={ui.Button__input}
              placeholder="Например: ученики курса"
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
          </label>
          <Button
            type="submit"
            variant="primary"
            loading={create.isPending}
            disabled={maxUses === null || daysNum === null}
          >
            Создать ссылку
          </Button>
        </form>
        {(maxUses === null || daysNum === null) && (
          <p className={s.AuthForms__text}>
            Человек: от 1 до {INVITE.USES_MAX}. Дней: от 1 до {INVITE.DAYS_MAX}.
          </p>
        )}
        {(invites.data ?? []).map((i) => (
          <InviteRow key={i.id} invite={i} />
        ))}
      </section>

      <section className={s.AuthForms__card} aria-labelledby="people-title">
        <h2 id="people-title" className={s.AuthForms__title}>
          Люди в CRM{list.length > 0 ? `: ${list.length}` : ''}
        </h2>
        {list.length === 0 ? (
          <p className={s.AuthForms__text}>
            Пока никого. Когда кто-то зарегистрируется по ссылке, он появится здесь.
          </p>
        ) : (
          <p className={s.AuthForms__text}>
            Человек забыл пароль и потерял код восстановления: нажмите «Сбросить пароль» и отправьте
            ему ссылку. «Закрыть вход» сразу выводит человека со всех устройств, его лиды не
            удаляются, вход можно открыть обратно.
          </p>
        )}
        {list.map((p) => (
          <PersonRow key={p.id} person={p} />
        ))}
      </section>
    </>
  );
}
