import s from '../auth/ui/AuthForms.module.scss';
import Button from '../../shared/ui/Button';
import { useSettings } from '../settings/queries';
import { setTourRunning } from '../tour/store';
import { setWizardOpen } from './store';

/** «Первый вход»: пройти мастер настройки или экскурсию ещё раз. */
export default function SetupSettings() {
  const state = useSettings().profile.onboarding;
  const status = { new: 'не пройдена', done: 'пройдена', skipped: 'пропущена' }[state];
  return (
    <section className={s.AuthForms__card} aria-labelledby="setup-title">
      <h2 id="setup-title" className={s.AuthForms__title}>
        Настройка и экскурсия
      </h2>
      <p className={s.AuthForms__text}>
        Первая настройка: {status}. Ответы о вашей нише и опыте читает подключённая нейросеть, чтобы
        советы были про ваше дело. Пройти настройку можно ещё раз, ответы обновятся.
      </p>
      <div className={s.AuthForms__actions}>
        <Button onClick={() => setWizardOpen(true)}>Пройти настройку заново</Button>
        <Button onClick={() => setTourRunning(true)}>Показать экскурсию</Button>
      </div>
    </section>
  );
}
