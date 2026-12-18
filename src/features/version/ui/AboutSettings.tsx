import { useState } from 'react';
import Button from '../../../shared/ui/Button';
import page from '../../auth/ui/AuthForms.module.scss';
import { APP_VERSION, BUILD_ID, BUILD_TIME, CAN_CHECK_UPDATES } from '../info';
import { fetchLatest, isNewerBuild } from '../latest';
import { setWhatsNew } from '../store';

const builtOn = (ms: number): string =>
  ms
    ? new Date(ms).toLocaleString('ru-RU', {
        day: 'numeric',
        month: 'long',
        hour: '2-digit',
        minute: '2-digit',
      })
    : '';

/** «О приложении» в Настройках: версия, когда собрана, «Что нового», проверка обновлений. */
export default function AboutSettings() {
  const [state, setState] = useState<'idle' | 'busy' | 'fresh' | 'newer' | 'fail'>('idle');
  const check = async () => {
    setState('busy');
    const v = await fetchLatest();
    if (!v) return setState('fail');
    setState(isNewerBuild(v, BUILD_ID) ? 'newer' : 'fresh');
  };
  return (
    <section className={page.AuthForms__card} aria-labelledby="about-title">
      <h2 id="about-title" className={page.AuthForms__title}>
        О приложении
      </h2>
      <p className={page.AuthForms__text}>
        Версия {APP_VERSION}
        {BUILD_TIME ? `, собрана ${builtOn(BUILD_TIME)}` : ''}.
        {state === 'fresh' && ' У вас самая свежая версия.'}
        {state === 'newer' && ' Вышла новая версия, обновите страницу.'}
        {state === 'fail' && ' Не получилось проверить, попробуйте позже.'}
      </p>
      <div className={page.AuthForms__actions}>
        <Button onClick={() => setWhatsNew(true, true)}>Что нового</Button>
        {CAN_CHECK_UPDATES &&
          (state === 'newer' ? (
            <Button variant="primary" onClick={() => location.reload()}>
              Обновить
            </Button>
          ) : (
            <Button onClick={() => void check()} loading={state === 'busy'}>
              Проверить обновления
            </Button>
          ))}
      </div>
    </section>
  );
}
