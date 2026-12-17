import { useEffect, useState } from 'react';
import Button from '../../../shared/ui/Button';
import Icon from '../../../shared/ui/Icon';
import Modal from '../../../shared/ui/Modal';
import { useTourRunning } from '../../tour/store';
import { useWizardOpen } from '../../onboarding/store';
import { useSettingsState } from '../../settings/queries';
import { enableSound, onSoundRunning, playNotifySound, probeSound } from '../sound';
import { PROMPT_SKIP_KEY } from '../soundConfig';
import s from './SoundPrompt.module.scss';

const skipped = (): boolean => {
  try {
    return sessionStorage.getItem(PROMPT_SKIP_KEY) === '1';
  } catch {
    return false;
  }
};

/**
 * Первый заход: браузер не пускает звук, пока человек ничего не нажал. Если звук заблокирован,
 * показываем окно с просьбой разрешить. Если разрешён, окна нет, уведомление просто зазвучит.
 */
export default function SoundPrompt() {
  const { settings, ready } = useSettingsState();
  const [open, setOpen] = useState(false);
  const wizardOpen = useWizardOpen(); // два окна подряд мешают: сначала мастер, потом звук
  const tourRunning = useTourRunning();
  const wanted = ready && settings.notify && settings.sound && !wizardOpen && !tourRunning;

  useEffect(() => {
    if (!wanted || skipped()) return;
    let alive = true;
    void probeSound().then((ok) => alive && !ok && setOpen(true));
    const off = onSoundRunning(() => setOpen(false));
    return () => {
      alive = false;
      off();
    };
  }, [wanted]);

  const allow = () => {
    void enableSound().then((ok) => {
      if (ok) playNotifySound(settings.soundKind);
      setOpen(false);
    });
  };
  const later = () => {
    try {
      sessionStorage.setItem(PROMPT_SKIP_KEY, '1');
    } catch {
      /* память вкладки недоступна: окно просто может появиться снова */
    }
    setOpen(false);
  };

  return (
    <Modal
      open={open}
      onOpenChange={(o) => !o && later()}
      title="Включите звук уведомлений"
      size="sm"
    >
      <div className={s.SoundPrompt__body}>
        <p className={s.SoundPrompt__text}>
          Браузер не включает звук, пока вы ничего не нажали на странице. Нажмите «Включить звук»:
          уведомления помощника будут приходить со звуком, и вы ничего не пропустите.
        </p>
        <div className={s.SoundPrompt__actions}>
          <Button variant="primary" onClick={allow}>
            <Icon name="bell" size={16} />
            Включить звук
          </Button>
          <Button variant="soft" onClick={later}>
            Не сейчас
          </Button>
        </div>
      </div>
    </Modal>
  );
}
