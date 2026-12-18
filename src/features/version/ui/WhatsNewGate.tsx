import { useEffect, useState } from 'react';
import { useWizardOpen } from '../../onboarding/store';
import { useSettingsState } from '../../settings/queries';
import { useTourRunning } from '../../tour/store';
import { releasesToShow } from '../changelog';
import { APP_VERSION, RELEASES } from '../info';
import { getSeenVersion, setSeenVersion } from '../seen';
import { setWhatsNew } from '../store';
import WhatsNewDialog from './WhatsNewDialog';

/**
 * После обновления один раз открывает «Что нового». Новому человеку (мастер ещё не пройден) окно
 * не показываем: ему и так хватает знакомства, а версию просто запоминаем.
 */
export default function WhatsNewGate() {
  const { ready, settings } = useSettingsState();
  const wizardOpen = useWizardOpen();
  const tourRunning = useTourRunning();
  // что человек видел до этого запуска: читаем один раз, окно берёт отсюда
  const [seen] = useState(getSeenVersion);

  useEffect(() => {
    if (!ready || wizardOpen || tourRunning) return;
    if (settings.profile.onboarding === 'new') {
      setSeenVersion(APP_VERSION);
      return;
    }
    if (releasesToShow(seen, APP_VERSION, RELEASES).length > 0) setWhatsNew(true);
    else setSeenVersion(APP_VERSION);
  }, [ready, wizardOpen, tourRunning, settings.profile.onboarding, seen]);

  return <WhatsNewDialog seen={seen} />;
}
