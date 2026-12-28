import { Link } from 'react-router';
import { ui } from '../../../shared/ui/Button';
import card from '../../auth/ui/AuthForms.module.scss';
import { activeStages } from '../../../shared/config/stages';
import { useFunnel } from '../queries';

/** Карточка в «Настройках»: какие стадии сейчас и вход в редактор. */
export default function StagesSettings() {
  const names = activeStages(useFunnel()).map((s) => s.name);
  return (
    <section className={card.AuthForms__card} aria-labelledby="stages-title">
      <h2 id="stages-title" className={card.AuthForms__title}>
        Стадии воронки
      </h2>
      <p className={card.AuthForms__text}>
        Сейчас: {names.join(', ')}. Стадии можно назвать по-своему, переставить, добавить свои и
        убрать лишние.
      </p>
      <div className={card.AuthForms__actions}>
        <Link className={ui.Button__btn} to="/stages">
          Настроить стадии
        </Link>
      </div>
    </section>
  );
}
