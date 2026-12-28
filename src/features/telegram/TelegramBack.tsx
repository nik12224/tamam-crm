import { useEffect, useState, useSyncExternalStore } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { onTelegramChange, telegramBack } from '../../shared/lib/telegram';

/** Так Radix помечает страницу, пока открыто окно, лист или карточка. */
const OVERLAY = 'data-scroll-locked';
const overlayOpen = () => document.body.hasAttribute(OVERLAY);

/**
 * Кнопка «Назад» в шапке Telegram (на Android и системная): сначала закрывает открытое окно
 * или карточку, потом возвращает на прошлый экран. На главном экране её нет.
 */
export default function TelegramBack() {
  const button = useSyncExternalStore(onTelegramChange, telegramBack);
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const [overlay, setOverlay] = useState(overlayOpen);

  useEffect(() => {
    if (!button) return;
    const update = () => setOverlay(overlayOpen());
    const watch = new MutationObserver(update);
    watch.observe(document.body, { attributes: true, attributeFilter: [OVERLAY] });
    update();
    return () => watch.disconnect();
  }, [button]);

  const visible = overlay || pathname !== '/';
  useEffect(() => {
    if (!button) return;
    if (visible) button.show();
    else button.hide();
  }, [button, visible]);

  useEffect(() => {
    if (!button) return;
    const back = () => {
      if (overlayOpen())
        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      // idx ведёт React Router: 0 значит, что раньше экранов не было
      else if ((history.state as { idx?: number } | null)?.idx) void navigate(-1);
      else void navigate('/', { replace: true });
    };
    button.onClick(back);
    return () => button.offClick(back);
  }, [button, navigate]);

  return null;
}
