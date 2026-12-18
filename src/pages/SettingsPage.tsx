import { useLogout, useMe } from '../features/auth/queries';
import ChangePasswordForm from '../features/auth/ui/ChangePasswordForm';
import s from '../features/auth/ui/AuthForms.module.scss';
import AssistantSettings, {
  BrandSettings,
  TouchGoalSettings,
} from '../features/settings/AssistantSettings';
import SetupSettings from '../features/onboarding/SetupSettings';
import AboutSettings from '../features/version/ui/AboutSettings';
import Button from '../shared/ui/Button';
import PageHeader from '../shared/ui/PageHeader';
import page from './DataPage.module.scss';

/** Настройки: кто вошёл, смена пароля, выход (здесь и на всех устройствах). */
export default function SettingsPage() {
  const me = useMe();
  const logout = useLogout(false);
  const logoutAll = useLogout(true);
  const login = me.data?.login ?? '';
  return (
    <>
      <PageHeader
        title="Настройки"
        sub={login ? `Вы вошли как ${login}` : undefined}
        search={false}
      />
      <div className={page.DataPage__grid}>
        <SetupSettings />
        <BrandSettings />
        <TouchGoalSettings />
        <AssistantSettings />
        <section className={s.AuthForms__card} aria-labelledby="pw-title">
          <h2 id="pw-title" className={s.AuthForms__title}>
            Пароль
          </h2>
          <p className={s.AuthForms__text}>
            После смены пароля другие устройства выйдут, и войти на них нужно будет заново.
          </p>
          {login ? <ChangePasswordForm login={login} /> : null}
        </section>
        <AboutSettings />
        <section className={s.AuthForms__card} aria-labelledby="exit-title">
          <h2 id="exit-title" className={s.AuthForms__title}>
            Выход
          </h2>
          <p className={s.AuthForms__text}>
            «Выйти везде» закроет вход на всех ваших устройствах, в том числе на потерянном
            телефоне.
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
