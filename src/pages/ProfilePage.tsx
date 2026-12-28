import { useLogout, useMe } from '../features/auth/queries';
import ChangePasswordForm from '../features/auth/ui/ChangePasswordForm';
import RecoveryCode from '../features/auth/ui/RecoveryCode';
import s from '../features/auth/ui/AuthForms.module.scss';
import Button from '../shared/ui/Button';
import Icon from '../shared/ui/Icon';
import PageHeader from '../shared/ui/PageHeader';
import page from './DataPage.module.scss';
import p from './ProfilePage.module.scss';

/** Профиль: кто вошёл, смена пароля, код восстановления, выход (здесь и на всех устройствах). */
export default function ProfilePage() {
  const me = useMe();
  const logout = useLogout(false);
  const logoutAll = useLogout(true);
  const login = me.data?.login ?? '';
  return (
    <>
      <PageHeader title="Профиль" search={false} />
      <div className={page.DataPage__grid}>
        <section className={s.AuthForms__card} aria-labelledby="who-title">
          <h2 id="who-title" className={s.AuthForms__title}>
            Аккаунт
          </h2>
          <div className={p.ProfilePage__who}>
            <i>
              <Icon name="user" size={22} />
            </i>
            <div>
              <b>{login}</b>
              <span>Логин для входа. Ваши лиды и сайты видите только вы.</span>
            </div>
          </div>
        </section>
        <section className={s.AuthForms__card} aria-labelledby="pw-title">
          <h2 id="pw-title" className={s.AuthForms__title}>
            Пароль
          </h2>
          <p className={s.AuthForms__text}>
            После смены пароля другие устройства выйдут, и войти на них нужно будет заново.
          </p>
          {login ? <ChangePasswordForm login={login} /> : null}
        </section>
        {login ? <RecoveryCode login={login} created={me.data?.recovery ?? 0} /> : null}
        <section className={s.AuthForms__card} aria-labelledby="exit-title">
          <h2 id="exit-title" className={s.AuthForms__title}>
            Выход
          </h2>
          <p className={s.AuthForms__text}>
            «Выйти на всех устройствах» закроет вход везде, в том числе на потерянном телефоне, и
            отключит ваш Telegram.
          </p>
          <div className={s.AuthForms__actions}>
            <Button onClick={() => logout.mutate()} loading={logout.isPending}>
              Выйти
            </Button>
            <Button
              variant="danger"
              onClick={() => logoutAll.mutate()}
              loading={logoutAll.isPending}
            >
              Выйти на всех устройствах
            </Button>
          </div>
        </section>
      </div>
    </>
  );
}
