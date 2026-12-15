import { useState, type FormEvent } from 'react';
import { AUTH } from '../../../server/config/auth';
import { HTTP_STATUS } from '../../../shared/config/http';
import { ApiError } from '../../../shared/api/errors';
import { SECONDS_PER_MINUTE } from '../../../shared/config/time';
import Button from '../../../shared/ui/Button';
import { toast } from '../../../shared/ui/toast';
import { passwordIssue, weakPasswordText } from '../passwordRules';
import { useChangePassword } from '../queries';
import s from './AuthForms.module.scss';

interface IChangePasswordFormProps {
  login: string;
  /** Первый вход: «текущий» пароль это временный, который выдал администратор. */
  forced?: boolean;
  onDone?: () => void;
}

/** Смена пароля: текущий, новый, повтор. Ошибки стоят рядом с полем. */
export default function ChangePasswordForm({ login, forced, onDone }: IChangePasswordFormProps) {
  const change = useChangePassword();
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [again, setAgain] = useState('');
  const [tried, setTried] = useState(false);
  const [serverError, setServerError] = useState<{
    field: 'current' | 'next' | 'form';
    text: string;
  } | null>(null);

  const nextError = tried ? passwordIssue(next, login) : '';
  const againError = tried && again !== next ? 'Пароли не совпадают.' : '';
  const currentError = tried && !current ? 'Введите текущий пароль.' : '';

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setTried(true);
    setServerError(null);
    if (!current || passwordIssue(next, login) || again !== next) return;
    change.mutate(
      { current, next },
      {
        onSuccess: () => {
          toast.show('Пароль изменён');
          setCurrent('');
          setNext('');
          setAgain('');
          setTried(false);
          onDone?.();
        },
        onError: (err) => {
          if (!(err instanceof ApiError))
            return setServerError({ field: 'form', text: 'Не удалось сохранить.' });
          if (err.code === 'wrong_current_password')
            return setServerError({
              field: 'current',
              text: forced ? 'Временный пароль не подошёл.' : 'Текущий пароль указан неверно.',
            });
          if (err.code === 'weak_password')
            return setServerError({ field: 'next', text: weakPasswordText(err.details) });
          if (err.status === HTTP_STATUS.TOO_MANY_REQUESTS) {
            const min = Math.max(1, Math.ceil(Number(err.details ?? 0) / SECONDS_PER_MINUTE));
            return setServerError({
              field: 'form',
              text: `Слишком много попыток. Повторите через ${min} мин.`,
            });
          }
          setServerError({ field: 'form', text: err.message });
        },
      },
    );
  };

  return (
    <form className={s.AuthForms__form} onSubmit={submit} noValidate>
      <input type="text" name="username" autoComplete="username" value={login} readOnly hidden />
      <label className={s.AuthForms__field}>
        <span>{forced ? 'Временный пароль' : 'Текущий пароль'}</span>
        <input
          type="password"
          autoComplete="current-password"
          maxLength={AUTH.PASSWORD_MAX}
          value={current}
          onChange={(e) => setCurrent(e.target.value)}
          aria-invalid={Boolean(currentError || serverError?.field === 'current') || undefined}
        />
        <em role="alert">
          {currentError || (serverError?.field === 'current' ? serverError.text : '')}
        </em>
      </label>
      <label className={s.AuthForms__field}>
        <span>Новый пароль</span>
        <input
          type="password"
          autoComplete="new-password"
          maxLength={AUTH.PASSWORD_MAX}
          value={next}
          onChange={(e) => setNext(e.target.value)}
          aria-invalid={Boolean(nextError || serverError?.field === 'next') || undefined}
        />
        <small>От {AUTH.PASSWORD_MIN} знаков, не как логин и не из одинаковых букв.</small>
        <em role="alert">{nextError || (serverError?.field === 'next' ? serverError.text : '')}</em>
      </label>
      <label className={s.AuthForms__field}>
        <span>Повторите новый пароль</span>
        <input
          type="password"
          autoComplete="new-password"
          maxLength={AUTH.PASSWORD_MAX}
          value={again}
          onChange={(e) => setAgain(e.target.value)}
          aria-invalid={Boolean(againError) || undefined}
        />
        <em role="alert">{againError}</em>
      </label>
      {serverError?.field === 'form' ? (
        <p className={s.AuthForms__error} role="alert">
          {serverError.text}
        </p>
      ) : null}
      <Button type="submit" variant="primary" loading={change.isPending}>
        {forced ? 'Сохранить и войти' : 'Сменить пароль'}
      </Button>
    </form>
  );
}
