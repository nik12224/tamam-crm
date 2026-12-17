import Button from '../../shared/ui/Button';
import Icon from '../../shared/ui/Icon';
import { useSettingsState } from '../settings/queries';
import { setWizardOpen } from './store';
import s from './SetupBanner.module.scss';

/** В «Нейросетях»: сначала настройте CRM, потом подключайте нейросеть, чтобы она прочитала готовый профиль. */
export default function SetupBanner() {
  const { settings, ready } = useSettingsState();
  if (!ready) return null;
  const done = settings.profile.onboarding === 'done';
  return (
    <section className={s.SetupBanner} data-done={done} aria-label="Настройка CRM">
      <i aria-hidden="true">
        <Icon name={done ? 'check' : 'alert'} size={18} />
      </i>
      <div>
        <b>{done ? 'CRM настроена' : 'Сначала настройте CRM'}</b>
        <p>
          {done
            ? 'Нейросеть прочитает ваш профиль: нишу, опыт и норму касаний. Теперь её можно подключать.'
            : 'Ответьте на несколько вопросов о себе. Тогда нейросеть сразу будет знать, чем вы занимаетесь, и не придётся объяснять заново. Подключить можно и сейчас, но она получит пустой профиль.'}
        </p>
      </div>
      <Button size="sm" variant={done ? 'default' : 'primary'} onClick={() => setWizardOpen(true)}>
        {done ? 'Посмотреть профиль' : 'Пройти настройку'}
      </Button>
    </section>
  );
}
