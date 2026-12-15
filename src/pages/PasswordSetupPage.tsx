import ChangePasswordForm from '../features/auth/ui/ChangePasswordForm';
import s from '../features/auth/ui/AuthForms.module.scss';

/** Первый вход: человек обязан заменить временный пароль на свой, пока дальше не пускаем. */
export default function PasswordSetupPage({ login }: { login: string }) {
  return (
    <main className={s.AuthForms__setup}>
      <section className={`${s.AuthForms__card} ${s.AuthForms__setupBox}`}>
        <h1 className={s.AuthForms__title}>Задайте свой пароль</h1>
        <p className={s.AuthForms__text}>
          Вы вошли как {login} с временным паролем. Придумайте свой: его будете знать только вы.
        </p>
        <ChangePasswordForm login={login} forced />
      </section>
    </main>
  );
}
