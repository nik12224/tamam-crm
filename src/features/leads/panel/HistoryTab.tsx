import { useMemo, useState } from 'react';
import type { IHistoryItem } from '../../../shared/api/types';
import { dayLabel, parseHistoryStamp } from '../../../shared/lib/date';
import Button, { ui } from '../../../shared/ui/Button';
import Icon, { type TIconName } from '../../../shared/ui/Icon';
import Loading from '../../../shared/ui/Loading';
import Message from '../../../shared/ui/Message';
import { useAddNote, useLeadHistory } from '../queries';
import s from './LeadPanel.module.scss';

const SYSTEM = /^(Лид создан|Запланировано|Стадия|Следующий шаг|✓ Сделано|Удал)/;

interface IEntry {
  id: number;
  time: string;
  day: string;
  title: string;
  body: string;
  icon: TIconName;
  kind: 'done' | 'stage' | 'step' | 'note' | 'sys';
}

function parse(h: IHistoryItem): IEntry {
  const when = parseHistoryStamp(h.at);
  const base = { id: h.id, time: when?.time ?? '', day: when?.iso ?? '' };
  const done = h.text.match(/^✓ (Сделано: .*?)\. (Итог: .*)$/s);
  if (done) return { ...base, title: done[1]!, body: done[2]!, icon: 'check', kind: 'done' };
  const st = h.text.match(/^(Стадия[^:]*): (.*)$/s);
  if (st) return { ...base, title: st[1]!, body: st[2]!, icon: 'arrow', kind: 'stage' };
  const nx = h.text.match(/^(Следующий шаг[^:]*): (.*)$/s);
  if (nx) return { ...base, title: nx[1]!, body: nx[2]!, icon: 'chev', kind: 'step' };
  if (SYSTEM.test(h.text)) return { ...base, title: h.text, body: '', icon: 'clock', kind: 'sys' };
  return { ...base, title: 'Заметка', body: h.text, icon: 'note', kind: 'note' };
}

export default function HistoryTab({ leadId }: { leadId: string }) {
  const { data, isPending, isError, error, refetch } = useLeadHistory(leadId);
  const add = useAddNote();
  const [text, setText] = useState('');

  const groups = useMemo(() => {
    const out: { day: string; items: IEntry[] }[] = [];
    for (const e of [...(data ?? [])].reverse().map(parse)) {
      const last = out[out.length - 1];
      if (last && last.day === e.day) last.items.push(e);
      else out.push({ day: e.day, items: [e] });
    }
    return out;
  }, [data]);

  const submit = () => {
    const v = text.trim();
    if (!v || add.isPending) return;
    add.mutate({ id: leadId, text: v }, { onSuccess: () => setText('') });
  };

  return (
    <div>
      <div className={s.LeadPanel__noteRow}>
        <textarea
          className={ui.Button__input}
          rows={2}
          maxLength={5000}
          placeholder="Заметка: что сказал клиент, о чём договорились"
          aria-label="Новая заметка"
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) submit();
          }}
        />
        <Button variant="soft" loading={add.isPending} disabled={!text.trim()} onClick={submit}>
          <Icon name="note" size={15} />
          Добавить
        </Button>
      </div>
      {isPending ? (
        <Loading rows={3} />
      ) : isError ? (
        <Message
          title="Не загрузилась история"
          action={{ label: 'Повторить', onClick: () => void refetch() }}
        >
          {error.message}
        </Message>
      ) : groups.length === 0 ? (
        <p className={s.LeadPanel__muted}>История пока пуста.</p>
      ) : (
        groups.map((g) => (
          <div key={g.day}>
            <div className={s.LeadPanel__day}>{g.day ? dayLabel(g.day) : 'Раньше'}</div>
            {g.items.map((e) => (
              <div key={e.id} className={s.LeadPanel__hist} data-kind={e.kind}>
                <span className={s.LeadPanel__hicon}>
                  <Icon name={e.icon} size={14} />
                </span>
                <div className={s.LeadPanel__hmain}>
                  <div className={s.LeadPanel__htitle}>
                    <b>{e.title}</b>
                    <time>{e.time}</time>
                  </div>
                  {e.body && (
                    <div className={e.kind === 'note' ? s.LeadPanel__hnote : s.LeadPanel__hbody}>
                      {e.body}
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        ))
      )}
    </div>
  );
}
