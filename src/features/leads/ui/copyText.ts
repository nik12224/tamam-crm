import { toast } from '../../../shared/ui/toast';

export async function copyText(text: string, done = 'Скопировано') {
  try {
    await navigator.clipboard.writeText(text);
    toast.show(done);
  } catch {
    toast.show('Браузер не дал скопировать. Выдели текст и скопируй вручную.');
  }
}

/**
 * Скопировать то, что ещё надо спросить у сервера (пароль). Safari даёт писать в буфер только сразу
 * после нажатия, поэтому отдаём ему обещание, а не готовый текст.
 */
export async function copyLater(load: () => Promise<string>, done: string) {
  const text = load();
  try {
    const blob = text.then((t) => new Blob([t], { type: 'text/plain' }));
    await navigator.clipboard.write([new ClipboardItem({ 'text/plain': blob })]);
    toast.show(done);
  } catch {
    // не пришёл сам текст: говорим почему, иначе виноват браузер
    await text.then(
      () => toast.show('Браузер не дал скопировать. Покажи пароль и скопируй вручную.'),
      (err: Error) => toast.show(err.message),
    );
  }
}
