import { useEffect, useMemo, useRef } from 'react';
import { useSearchParams } from 'react-router';
import { aiFoundOf } from '../features/leads/aiFound';
import { matchLead } from '../features/leads/filter';
import AiFoundBadge from '../features/leads/ui/AiFoundBadge';
import AiSparkle from '../shared/ui/AiSparkle';
import { useLeads } from '../features/leads/queries';
import { agoLabel, dueKey, isOpen } from '../features/leads/step';
import { stepCell } from '../features/leads/stepCell';
import { useOpenLead } from '../features/leads/useOpenLead';
import { useSelection } from '../features/leads/useSelection';
import BulkBar from '../features/leads/ui/BulkBar';
import StageBadge from '../features/leads/ui/StageBadge';
import { stepIcon } from '../features/leads/ui/stepMeta';
import type { TLeadDto, TStage } from '../shared/api/types';
import { STAGES, stageMeta } from '../shared/config/stages';
import Icon from '../shared/ui/Icon';
import PageHeader from '../shared/ui/PageHeader';
import Loading from '../shared/ui/Loading';
import Message from '../shared/ui/Message';
import s from './LeadsPage.module.scss';

type TStageFilter = 'active' | 'client' | TStage;
type TOwner = 'all' | 'me' | 'client';

/** Кнопки фильтра по порядку: клиенты сразу после «Ждём оплату», потом Пауза и Отказ. */
const FILTERS = STAGES.flatMap((st): Exclude<TStageFilter, 'active'>[] =>
  st === 'paid' ? [st, 'client'] : [st],
);

const isStage = (v: string | null): v is TStage => !!v && (STAGES as readonly string[]).includes(v);

function FilterLabel({ stage }: { stage: (typeof FILTERS)[number] }) {
  const client = stage === 'client';
  const { label, color } = stageMeta({ stage: client ? 'paid' : stage, client });
  return (
    <>
      <i style={{ background: color }} />
      {client ? 'Клиенты' : label}
    </>
  );
}

export default function LeadsPage() {
  const { data, isPending, isError, error, refetch } = useLeads();
  const [params, setParams] = useSearchParams();
  const sel = useSelection();
  const { open } = useOpenLead();
  const q = params.get('q') ?? '';
  const stageParam = params.get('stage');
  const stage: TStageFilter =
    stageParam === 'client' || isStage(stageParam) ? stageParam : 'active';
  const owner: TOwner =
    params.get('owner') === 'me' ? 'me' : params.get('owner') === 'client' ? 'client' : 'all';
  const desc = params.get('sort') === 'due-desc';
  // «Проверить»: лиды, которых нашла нейросеть и которые человек ещё не подтвердил
  const onlyFound = params.get('found') === '1';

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
  const clientCount = all.filter((l) => l.client).length;
  const foundCount = all.filter((l) => aiFoundOf(l)).length;
  const rows = useMemo(() => {
    const inStage = (l: TLeadDto): boolean => {
      // поиск по активным находит и клиентов: их ищут по имени, не помня, что они уже заплатили
      if (stage === 'active') return isOpen(l) || (l.client && q.trim() !== '');
      return stage === 'client' ? l.client : l.stage === stage && !l.client;
    };
    const out = all.filter(
      (l) =>
        (onlyFound ? !!aiFoundOf(l) : inStage(l)) &&
        (owner === 'all' || l.nextActionOwner === owner) &&
        matchLead(l, q),
    );
    out.sort((a, b) =>
      desc ? dueKey(b).localeCompare(dueKey(a)) : dueKey(a).localeCompare(dueKey(b)),
    );
    return out;
  }, [all, stage, owner, q, desc, onlyFound]);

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
              aria-pressed={stage === 'active' && !onlyFound}
              onClick={() =>
                setParams(
                  (p) => {
                    const n = new URLSearchParams(p);
                    n.delete('stage');
                    n.delete('found');
                    return n;
                  },
                  { replace: true },
                )
              }
            >
              Активные · {activeCount}
            </button>
            {(foundCount > 0 || onlyFound) && (
              <button
                type="button"
                className={s.LeadsPage__pill}
                aria-pressed={onlyFound}
                onClick={() => set('found', onlyFound ? null : '1')}
                title="Лиды, которых нашла нейросеть: проверьте данные"
              >
                <AiSparkle size={12} />
                Проверить · {foundCount}
              </button>
            )}
            {FILTERS.map((st) => (
              <button
                key={st}
                type="button"
                className={s.LeadsPage__pill}
                aria-pressed={stage === st && !onlyFound}
                onClick={() =>
                  setParams(
                    (p) => {
                      const n = new URLSearchParams(p);
                      n.set('stage', st);
                      n.delete('found');
                      return n;
                    },
                    { replace: true },
                  )
                }
              >
                <FilterLabel stage={st} />
                {st === 'client' && clientCount > 0 && ` · ${clientCount}`}
              </button>
            ))}
          </div>
          <div className={s.LeadsPage__tabs} role="group" aria-label="Чей ход">
            {(
              [
                ['all', 'Все'],
                ['me', 'Мой ход'],
                ['client', 'Жду ответа'],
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
                          {aiFoundOf(l) && <AiFoundBadge />}
                          <small>{[l.city, l.niche].filter(Boolean).join(' · ')}</small>
                        </td>
                        <td>
                          <StageBadge lead={l} />
                        </td>
                        <td className={c.tone === 'warn' ? s.LeadsPage__warn : ''}>
                          <span className={s.LeadsPage__step}>
                            {(c.text && l.nextDate !== '') || l.nextActionOwner === 'client' ? (
                              <Icon name={stepIcon(l)} size={14} />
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
