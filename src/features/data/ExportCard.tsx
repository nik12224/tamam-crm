import { useState } from 'react';
import { inTelegram, TELEGRAM_NO_FILES } from '../../shared/lib/telegram';
import Button from '../../shared/ui/Button';
import Icon from '../../shared/ui/Icon';
import { toast } from '../../shared/ui/toast';
import { fetchCollection } from './api';
import { buildExport, exportFileName } from './transfer';
import s from './DataCards.module.scss';

type TBusy = '' | 'file' | 'copy';

/** Экспорт: свежие данные с сервера в формате старой CRM, файлом или в буфер. */
export default function ExportCard() {
  const [busy, setBusy] = useState<TBusy>('');

  const load = async (): Promise<string> => {
    const [leads, sites] = await Promise.all([fetchCollection('leads'), fetchCollection('sites')]);
    return JSON.stringify(buildExport(leads, sites));
  };
  const run = async (kind: TBusy, action: (json: string) => Promise<void> | void) => {
    setBusy(kind);
    try {
      await action(await load());
    } catch (e) {
      toast.show(`Не получилось: ${e instanceof Error ? e.message : 'ошибка'}`);
    } finally {
      setBusy('');
    }
  };
  const download = (json: string) => {
    if (inTelegram()) throw new Error(TELEGRAM_NO_FILES);
    const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = exportFileName();
    a.click();
    URL.revokeObjectURL(url);
    toast.show('Файл сохранён');
  };
  const copy = async (json: string) => {
    await navigator.clipboard.writeText(json);
    toast.show('Скопировано');
  };

  return (
    <section className={s.DataCards__card} aria-labelledby="export-title">
      <h2 id="export-title" className={s.DataCards__title}>
        Экспорт
      </h2>
      <p className={s.DataCards__text}>
        Все лиды, история и сайты одним файлом. Подойдёт и старой версии CRM. В файле телефоны
        людей: храните его у себя и никому не отправляйте.
      </p>
      <div className={s.DataCards__actions}>
        <Button
          variant="primary"
          loading={busy === 'file'}
          disabled={busy !== ''}
          onClick={() => void run('file', download)}
        >
          <Icon name="download" size={16} />
          Скачать файл
        </Button>
        <Button
          variant="soft"
          loading={busy === 'copy'}
          disabled={busy !== ''}
          onClick={() => void run('copy', copy)}
        >
          <Icon name="copy" size={16} />
          Скопировать
        </Button>
      </div>
    </section>
  );
}
