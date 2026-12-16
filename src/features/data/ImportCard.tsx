import { useQueryClient } from '@tanstack/react-query';
import { useMemo, useRef, useState } from 'react';
import { MAX_IMPORT_FILE_BYTES, MAX_IMPORT_TEXT_CHARS } from '../../shared/config/ui';
import Button, { ui } from '../../shared/ui/Button';
import Modal from '../../shared/ui/Modal';
import { toast } from '../../shared/ui/toast';
import { leadPhoneKeys, phoneKeys } from '../../server/domain/phoneKey';
import { leadKeys, useLeads } from '../leads/queries';
import { siteKeys, useSites } from '../sites/queries';
import { putDoc, type TCollection } from './api';
import { parseImport, type ITransferDoc } from './transfer';
import s from './DataCards.module.scss';

interface IProgress {
  done: number;
  total: number;
}

/** Импорт: файл или вставленный текст, проверка, число совпадений и запись по одной с прогрессом. */
export default function ImportCard() {
  const qc = useQueryClient();
  const leads = useLeads();
  const sites = useSites();
  const fileRef = useRef<HTMLInputElement>(null);
  const [text, setText] = useState('');
  const [confirm, setConfirm] = useState(false);
  const [skipDup, setSkipDup] = useState(true);
  const [progress, setProgress] = useState<IProgress | null>(null);
  const [result, setResult] = useState('');

  const parsed = useMemo(() => (text.trim() ? parseImport(text) : null), [text]);
  const file = parsed?.ok ? parsed.file : null;
  const total = file ? file.leads.length + file.sites.length : 0;
  const overlap = useMemo(() => {
    if (!file) return { leads: 0, sites: 0 };
    const lead = new Set((leads.data ?? []).map((l) => l.id));
    const site = new Set((sites.data ?? []).map((x) => x.id));
    return {
      leads: file.leads.filter((d) => lead.has(d.id)).length,
      sites: file.sites.filter((d) => site.has(d.id)).length,
    };
  }, [file, leads.data, sites.data]);

  /** Лиды из файла, чей номер уже есть у другого лида в CRM (совпадение по id не считается). */
  const dupIds = useMemo(() => {
    const out = new Set<string>();
    if (!file) return out;
    const owners = new Map<string, string[]>();
    for (const l of leads.data ?? []) {
      for (const k of leadPhoneKeys(l)) owners.set(k, [...(owners.get(k) ?? []), l.id]);
    }
    for (const d of file.leads) {
      const raw = typeof d.data.phone === 'string' ? d.data.phone : '';
      if (phoneKeys(raw).some((k) => owners.get(k)?.some((id) => id !== d.id))) out.add(d.id);
    }
    return out;
  }, [file, leads.data]);

  const onFile = async (f: File | undefined) => {
    if (!f) return;
    setResult('');
    if (f.size > MAX_IMPORT_FILE_BYTES) {
      toast.show('Файл слишком большой');
      return;
    }
    setText(await f.text());
    if (fileRef.current) fileRef.current.value = '';
  };

  const run = async () => {
    if (!file) return;
    setConfirm(false);
    const jobs: [TCollection, ITransferDoc][] = [
      ...file.leads
        .filter((d) => !(skipDup && dupIds.has(d.id)))
        .map((d): [TCollection, ITransferDoc] => ['leads', d]),
      ...file.sites.map((d): [TCollection, ITransferDoc] => ['sites', d]),
    ];
    let ok = 0;
    let fail = 0;
    setProgress({ done: 0, total: jobs.length });
    for (const [col, doc] of jobs) {
      try {
        await putDoc(col, doc);
        ok++;
      } catch {
        fail++;
      }
      setProgress({ done: ok + fail, total: jobs.length });
    }
    setProgress(null);
    setResult(`Готово: загружено ${ok}${fail ? `, не удалось ${fail}` : ''}.`);
    if (!fail) setText('');
    await Promise.all([
      qc.invalidateQueries({ queryKey: leadKeys.all }),
      qc.invalidateQueries({ queryKey: siteKeys.all }),
    ]);
  };

  const busy = progress !== null;
  return (
    <section className={s.DataCards__card} aria-labelledby="import-title">
      <h2 id="import-title" className={s.DataCards__title}>
        Импорт
      </h2>
      <p className={s.DataCards__text}>
        Выберите файл из «Экспорта» или вставьте его текст. Совпавшие лиды и сайты обновятся,
        остальные добавятся. Ничего не удаляется.
      </p>
      <div className={s.DataCards__actions}>
        <input
          ref={fileRef}
          type="file"
          accept=".json,application/json"
          hidden
          onChange={(e) => void onFile(e.target.files?.[0])}
        />
        <Button variant="soft" disabled={busy} onClick={() => fileRef.current?.click()}>
          Выбрать файл
        </Button>
      </div>
      <label className={s.DataCards__field}>
        <span>Или вставьте текст</span>
        <textarea
          className={`${ui.Button__input} ${s.DataCards__area}`}
          spellCheck={false}
          maxLength={MAX_IMPORT_TEXT_CHARS}
          value={text}
          disabled={busy}
          onChange={(e) => {
            setText(e.target.value);
            setResult('');
          }}
        />
      </label>
      {parsed && !parsed.ok && <p className={ui.Button__err}>{parsed.error}</p>}
      {file && (
        <p className={s.DataCards__sum} role="status">
          В файле: лидов {file.leads.length}, сайтов {file.sites.length}
          {parsed?.ok && parsed.skipped > 0 ? `, пропущено битых: ${parsed.skipped}` : ''}.
        </p>
      )}
      {progress && (
        <p className={s.DataCards__sum} role="status">
          Загрузка: {progress.done} из {progress.total}
        </p>
      )}
      {result && (
        <p className={s.DataCards__sum} role="status">
          {result}
        </p>
      )}
      <div className={s.DataCards__actions}>
        <Button
          variant="primary"
          disabled={total === 0 || busy}
          loading={busy}
          onClick={() => setConfirm(true)}
        >
          Импортировать
        </Button>
      </div>

      <Modal open={confirm} onOpenChange={setConfirm} title="Импортировать данные?" size="sm">
        <div className={s.DataCards__confirm}>
          <p className={s.DataCards__text}>
            Будет загружено записей: {total}. Из них совпадает с уже существующими: лидов{' '}
            {overlap.leads}, сайтов {overlap.sites}. Эти записи и история лидов перезапишутся
            данными из файла.
          </p>
          {dupIds.size > 0 && (
            <label className={s.DataCards__check}>
              <input
                type="checkbox"
                checked={skipDup}
                onChange={(e) => setSkipDup(e.target.checked)}
              />
              Не загружать лидов с номером, который уже есть у другого лида ({dupIds.size})
            </label>
          )}
          <div className={s.DataCards__actions}>
            <Button variant="soft" onClick={() => setConfirm(false)}>
              Отмена
            </Button>
            <Button variant="primary" onClick={() => void run()}>
              Импортировать
            </Button>
          </div>
        </div>
      </Modal>
    </section>
  );
}
