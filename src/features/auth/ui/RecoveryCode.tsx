import { useState, type FormEvent } from 'react';
import { AUTH } from '../../../server/config/auth';
import { ApiError } from '../../../shared/api/errors';
import { HTTP_STATUS } from '../../../shared/config/http';
import { SECONDS_PER_MINUTE } from '../../../shared/config/time';
import Button from '../../../shared/ui/Button';
import { copyText } from '../../leads/ui/copyText';
import { useCreateRecoveryCode } from '../queries';
import s from './AuthForms.module.scss';

interface IRecoveryCodeProps {
  login: string;
  /** Когда создан нынешний код, мс. 0: кода нет. */
  created: number;
}

const date = (ms: number) => new Date(ms).toLocaleDateString('ru-RU');

/**
 * Код восстановления пароля: с ним и логином можно задать новый пароль на странице «Забыли пароль».
 * Новый код создаётся только с текущим паролем и показывается один раз.
 */
export default function RecoveryCode({ login, created }: IRecoveryCodeProps) {
  const create = useCreateRecoveryCode();
  const [current, setCurrent] = useState('');
  const [code, setCode] = useState('');
  const [error, setError] = useState('');

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setError('');
    if (!current) return setError('Введите текущий пароль.');
    create.mutate(
      { current },
      {
        onSuccess: (r) => {
          setCode(r.code);
          setCurrent('');
        },
        onError: (err) => {
          if (!(err instanceof ApiError)) return setError('Не удалось создать код.');
          if (err.code === 'wrong_current_password') return setError('Пароль указан неверно.');
          if (err.status === HTTP_STATUS.TOO_MANY_REQUESTS) {
            const min = Math.max(1, Math.ceil(Number(err.details ?? 0) / SECONDS_PER_MINUTE));
            return setError(`Слишком много попыток. Повторите через ${min} мин.`);
          }
          setError('Не удалось создать код.');
        },
      },
    );
  };

  return (
    <section className={s.AuthForms__card} aria-labelledby="recovery-title">
      <h2 id="recovery-title" className={s.AuthForms__title}>
        Код восстановления
      </h2>
      <p className={s.AuthForms__text}>
        Если забудете пароль, на странице входа нажмите «Забыли пароль?» и введите логин и этот код.{' '}
        {created
          ? `Нынешний код создан ${date(created)}.`
          : 'Кода пока нет: создайте его сейчас, пока помните пароль.'}
      </p>
      {code ? (
        <>
          <div className={s.AuthForms__code} aria-label="Код восстановления">
            {code}
          </div>
          <p className={s.AuthForms__text}>
            Сохраните код в заметках или на бумаге: больше мы его не покажем.
            {created ? ' Прежний код уже не работает.' : ''}
          </p>
          <div className={s.AuthForms__actions}>
            <Button variant="primary" onClick={() => copyText(code, 'Код скопирован')}>
              Скопировать код
            </Button>
            <Button onClick={() => setCode('')}>Я сохранил код</Button>
          </div>
        </>
      ) : (
        <form className={s.AuthForms__form} onSubmit={submit} noValidate>
          <input
            type="text"
            name="username"
            autoComplete="username"
            value={login}
            readOnly
            hidden
          />
          <label className={s.AuthForms__field}>
            <span>Текущий пароль</span>
            <input
              type="password"
              autoComplete="current-password"
              maxLength={AUTH.PASSWORD_MAX}
              value={current}
              onChange={(e) => {
                setCurrent(e.target.value);
                setError('');
              }}
              aria-invalid={Boolean(error) || undefined}
            />
            <em role="alert">{error}</em>
          </label>
          <Button type="submit" variant="primary" loading={create.isPending}>
            {created ? 'Создать новый код' : 'Создать код'}
          </Button>
        </form>
      )}
    </section>
  );
}
