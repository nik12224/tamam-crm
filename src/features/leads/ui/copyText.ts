import { toast } from '../../../shared/ui/toast';

export async function copyText(text: string, done = 'Скопировано') {
  try {
    await navigator.clipboard.writeText(text);
    toast.show(done);
  } catch {
    toast.show('Браузер не дал скопировать. Выдели номер и скопируй вручную.');
  }
}
