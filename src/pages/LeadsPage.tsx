import { useEffect, useMemo, useRef } from 'react';
import { useSearchParams } from 'react-router';
import { matchLead } from '../features/leads/filter';
import { useLeads } from '../features/leads/queries';
import { agoLabel, dueKey, dueLabel, isOpen, silentLabel, stepState } from '../features/leads/step';
import { useOpenLead } from '../features/leads/useOpenLead';
import { useSelection } from '../features/leads/useSelection';
import BulkBar from '../features/leads/ui/BulkBar';
import StageBadge from '../features/leads/ui/StageBadge';
import { NEXT_TYPE_ICONS, NEXT_TYPE_LABELS } from '../features/leads/ui/stepMeta';
import type { TLeadDto, TStage } from '../shared/api/types';
import { STAGES, STAGE_COLORS, STAGE_SHORT } from '../shared/config/stages';
import Icon from '../shared/ui/Icon';
import PageHeader from '../shared/ui/PageHeader';
import Loading from '../shared/ui/Loading';
import Message from '../shared/ui/Message';
import s from './LeadsPage.module.scss';

type TStageFilter = 'active' | TStage;
type TOwner = 'all' | 'me' | 'client';

const isStage = (v: string | null): v is TStage => !!v && (STAGES as readonly string[]).includes(v);

function stepCell(l: TLeadDto) {
  if (!isOpen(l)) return { text: '', label: '', tone: 'none' };
  if (!l.nextDate && l.nextActionOwner !== 'client')
    return { text: 'Нет шага', label: '', tone: 'warn' };
  const tone = l.nextActionOwner === 'client' ? 'amber' : stepState(l);
  const label = l.nextActionOwner === 'client' ? silentLabel(l) : dueLabel(l);
  return { text: l.next || NEXT_TYPE_LABELS[l.nextActionType], label, tone };
}

export default function LeadsPage() {
  const { data, isPending, isError, error, refetch } = useLeads();
  const [params, setParams] = useSearchParams();
  const sel = useSelection();
  const { open } = useOpenLead();
  const q = params.get('q') ?? '';
  const stageParam = params.get('stage');
  const stage: TStageFilter = isStage(stageParam) ? stageParam : 'active';
  const owner: TOwner =
    params.get('owner') === 'me' ? 'me' : params.get('owner') === 'client' ? 'client' : 'all';
  const desc = params.get('sort') === 'due-desc';

  const set = (k: string, v: string | null) =>
    setParams(
      (p) => {
        const n = new URLSearchParams(p);
        if (v) n.set(k, v);
        else n.delete(k);
        return n;
      },
      { replace: true },
    );

  const all = useMemo(() => data ?? [], [data]);
  const activeCount = all.filter(isOpen).length;
  const rows = useMemo(() => {
    const out = all.filter(
      (l) =>
        (stage === 'active' ? isOpen(l) : l.stage === stage) &&
        (owner === 'all' || l.nextActionOwner === owner) &&
        matchLead(l, q),
    );
    out.sort((a, b) =>
      desc ? dueKey(b).localeCompare(dueKey(a)) : dueKey(a).localeCompare(dueKey(b)),
    );
    return out;
  }, [all, stage, owner, q, desc]);

  // выбор не должен пережить фильтр: убираем из выбранных тех, кого уже не видно
  const { ids, setMany, clear } = sel;
  useEffect(() => {
    const visible = new Set(rows.map((r) => r.id));
    const gone = [...ids].filter((id) => !visible.has(id));
    if (gone.length) setMany(gone, false);
  }, [rows, ids, setMany]);

  const allOn = rows.length > 0 && rows.every((r) => ids.has(r.id));
  const someOn = rows.some((r) => ids.has(r.id));
  const master = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (master.current) master.current.indeterminate = someOn && !allOn;
  }, [someOn, allOn]);

  return (
    <>
      <PageHeader title="Все лиды" sub={isPending ? '' : `${all.length} лидов`} />
      {isPending ? (
        <Loading />
      ) : isError ? (
        <Message
          title="Не получилось загрузить лидов"
          action={{ label: 'Повторить', onClick: () => void refetch() }}
        >
          {error.message}
        </Message>
      ) : (
        <>
          <div className={s.LeadsPage__filters} role="group" aria-label="Стадия">
            <button
              type="button"
              className={s.LeadsPage__pill}
              aria-pressed={stage === 'active'}
              onClick={() => set('stage', null)}
            >
              Активные · {activeCount}
            </button>
            {STAGES.map((st) => (
              <button
                key={st}
                type="button"
                className={s.LeadsPage__pill}
                aria-pressed={stage === st}
                onClick={() => set('stage', st)}
              >
                <i style={{ background: STAGE_COLORS[st] }} />
                {STAGE_SHORT[st]}
              </button>
            ))}
          </div>
          <div className={s.LeadsPage__tabs} role="group" aria-label="Чей ход">
            {(
              [
                ['all', 'Все'],
                ['me', 'Мой ход'],
                ['client', 'Ждём клиента'],
              ] as const
            ).map(([v, label]) => (
              <button
                key={v}
                type="button"
                aria-pressed={owner === v}
                onClick={() => set('owner', v === 'all' ? null : v)}
              >
                {label}
              </button>
            ))}
          </div>

          {rows.length === 0 ? (
            <Message title={q ? 'Ничего не найдено' : 'Здесь пока пусто'}>
              {q ? `Нет лидов по запросу «${q}».` : 'Нет лидов с такими фильтрами.'}
            </Message>
          ) : (
            <div className={s.LeadsPage__card}>
              <table className={s.LeadsPage__table}>
                <thead>
                  <tr>
                    <th className={s.LeadsPage__check}>
                      <input
                        ref={master}
                        type="checkbox"
                        aria-label="Выбрать всех в списке"
                        checked={allOn}
                        onChange={(e) =>
                          setMany(
                            rows.map((r) => r.id),
                            e.target.checked,
                          )
                        }
                      />
                    </th>
                    <th>Лид</th>
                    <th>Стадия</th>
                    <th>Следующий шаг</th>
                    <th>
                      <button
                        type="button"
                        className={s.LeadsPage__sort}
                        onClick={() => set('sort', desc ? null : 'due-desc')}
                        aria-label={`Сортировка по сроку: ${desc ? 'сначала поздние' : 'сначала ранние'}`}
                      >
                        Срок {desc ? '↓' : '↑'}
                      </button>
                    </th>
                    <th>Сумма</th>
                    <th>Обновлён</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((l) => {
                    const c = stepCell(l);
                    return (
                      <tr key={l.id} data-on={ids.has(l.id)} onClick={() => open(l.id)}>
                        <td className={s.LeadsPage__check} onClick={(e) => e.stopPropagation()}>
                          <input
                            type="checkbox"
                            aria-label={`Выбрать: ${l.name}`}
                            checked={ids.has(l.id)}
                            onChange={() => sel.toggle(l.id)}
                          />
                        </td>
                        <td className={s.LeadsPage__lead}>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              open(l.id);
                            }}
                          >
                            {l.name || 'Без имени'}
                          </button>
                          <small>{[l.city, l.niche].filter(Boolean).join(' · ')}</small>
                        </td>
                        <td>
                          <StageBadge stage={l.stage} />
                        </td>
                        <td className={c.tone === 'warn' ? s.LeadsPage__warn : ''}>
                          <span className={s.LeadsPage__step}>
                            {(c.text && l.nextDate !== '') || l.nextActionOwner === 'client' ? (
                              <Icon name={NEXT_TYPE_ICONS[l.nextActionType]} size={14} />
                            ) : null}
                            <span>{c.text}</span>
                          </span>
                        </td>
                        <td className={s.LeadsPage__due} data-tone={c.tone}>
                          {c.label}
                        </td>
                        <td className={s.LeadsPage__amount}>{l.amount || '·'}</td>
                        <td className={s.LeadsPage__upd}>{agoLabel(l.updated)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
          <BulkBar ids={ids} onClear={clear} />
        </>
      )}
    </>
  );
}
