import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router';
import { useDemoOpens } from '../features/demo/queries';
import { hotLeads } from '../features/demo/stats';
import { groupToday, leadCounters } from '../features/leads/today';
import { matchLead } from '../features/leads/filter';
import { useLeads } from '../features/leads/queries';
import { isOpen } from '../features/leads/step';
import { useOpenLead } from '../features/leads/useOpenLead';
import { useSelectMode } from '../features/leads/useSelectMode';
import BulkBar from '../features/leads/ui/BulkBar';
import SelectModeButton from '../features/leads/ui/SelectModeButton';
import LeadRow, { type TRowMode } from '../features/leads/ui/LeadRow';
import { stepLabel } from '../features/leads/ui/stepMeta';
import type { TLeadDto } from '../shared/api/types';
import { useFunnel } from '../features/stages/queries';
import { activeStages } from '../shared/config/stages';
import { longToday } from '../shared/lib/date';
import TouchCounter from '../features/touches/ui/TouchCounter';
import TodayRenewals from '../features/projects/ui/TodayRenewals';
import { useDueRenewals } from '../features/projects/useRenewals';
import TodayTasks, { useDueTasks } from '../features/projects/ui/TodayTasks';
import PageHeader from '../shared/ui/PageHeader';
import Loading from '../shared/ui/Loading';
import Message from '../shared/ui/Message';
import s from './TodayPage.module.scss';
import { MS_PER_MINUTE } from '../shared/config/time';
import { WEEK_PREVIEW_COUNT } from '../shared/config/ui';

export default function TodayPage() {
  const { data, isPending, isError, error, refetch } = useLeads();
  const [params] = useSearchParams();
  const q = params.get('q') ?? '';
  const stages = useFunnel();
  const { open } = useOpenLead();
  const sel = useSelectMode();
  const all = useMemo(() => data ?? [], [data]);
  const leads = useMemo(() => all.filter((l) => matchLead(l, q, stages)), [all, q, stages]);
  // раз в минуту пересчитываем сроки: шаг на 15:00 после 15:00 становится «просрочено»
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), MS_PER_MINUTE);
    return () => clearInterval(t);
  }, []);
  const g = useMemo(() => groupToday(leads, now), [leads, now]);
  const taskCount = useDueTasks(q).length + useDueRenewals(q).length;
  const { opens } = useDemoOpens();
  // «Открыл демо»: свежие открытия поднимаем наверх и не дублируем в других группах
  const hot = useMemo(() => hotLeads(leads, opens, now.getTime()), [leads, opens, now]);
  const hotIds = useMemo(() => new Set(hot.map((l) => l.id)), [hot]);
  const rest = (list: TLeadDto[]) => list.filter((l) => !hotIds.has(l.id));
  const c = leadCounters(all);

  const funnel = useMemo(() => {
    const counts = new Map<string, number>();
    for (const l of all) if (isOpen(l)) counts.set(l.stage, (counts.get(l.stage) ?? 0) + 1);
    return counts;
  }, [all]);
  const maxCount = Math.max(1, ...funnel.values());

  const groups: [string, string, TLeadDto[], TRowMode][] = [
    ['#8b5cf6', 'Открыл демо', hot, 'today'],
    ['var(--red)', 'Просрочено', rest(g.overdue), 'today'],
    ['var(--teal)', 'На сегодня', rest(g.today), 'today'],
    ['var(--amber)', 'Ждём ответа клиента', rest(g.waiting), 'waiting'],
    ['var(--muted)', 'Активные без шага', rest(g.noStep), 'nostep'],
  ];
  const shown = groups.reduce((n, [, , list]) => n + list.length, 0);

  return (
    <>
      <PageHeader title="Сегодня" sub={longToday()}>
        <SelectModeButton selecting={sel.selecting} onToggle={sel.toggleSelecting} />
      </PageHeader>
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
        <div className={s.TodayPage__layout}>
          <div>
            <div className={s.TodayPage__stats}>
              <div className={s.TodayPage__stat} data-tone="red">
                <b>{g.overdue.length}</b>
                <span>Просрочено</span>
              </div>
              <div className={s.TodayPage__stat} data-tone="teal">
                <b>{g.today.length}</b>
                <span>На сегодня</span>
              </div>
              <div className={s.TodayPage__stat} data-tone="amber">
                <b>{g.waiting.length}</b>
                <span>Ждём ответа</span>
              </div>
              <div className={s.TodayPage__stat}>
                <b>{g.noStep.length}</b>
                <span>Без шага</span>
              </div>
            </div>
            <TodayTasks q={q} />
            <TodayRenewals q={q} />
            {shown === 0 ? (
              taskCount > 0 ? null : q ? (
                <Message title="Ничего не найдено">Нет дел по запросу «{q}». Очисти поиск.</Message>
              ) : (
                <Message title="На сегодня всё">
                  Дел с просроченным или сегодняшним сроком нет.
                </Message>
              )
            ) : (
              groups.map(([color, title, list, mode]) =>
                list.length === 0 ? null : (
                  <section key={title} className={s.TodayPage__group} aria-label={title}>
                    <h2 className={s.TodayPage__gh}>
                      {sel.selecting && (
                        <input
                          type="checkbox"
                          className={s.TodayPage__check}
                          aria-label={`Выбрать всех: ${title}`}
                          checked={list.every((l) => sel.ids.has(l.id))}
                          onChange={(e) =>
                            sel.setMany(
                              list.map((l) => l.id),
                              e.target.checked,
                            )
                          }
                        />
                      )}
                      <i style={{ background: color }} />
                      {title} · {list.length}
                    </h2>
                    <div className={s.TodayPage__card}>
                      {list.map((l) => (
                        <LeadRow
                          key={l.id}
                          lead={l}
                          mode={mode}
                          onOpen={open}
                          selecting={sel.selecting}
                          selected={sel.ids.has(l.id)}
                          onToggle={sel.toggle}
                        />
                      ))}
                    </div>
                  </section>
                ),
              )
            )}
          </div>
          <aside className={s.TodayPage__aside} aria-label="Сводка">
            <TouchCounter />
            <section className={s.TodayPage__panel}>
              <h2>Воронка</h2>
              {activeStages(stages).map((st) => (
                <div key={st.key} className={s.TodayPage__funnel}>
                  <span>{st.name}</span>
                  <span className={s.TodayPage__track}>
                    <i
                      style={{
                        width: `${((funnel.get(st.key) ?? 0) / maxCount) * 100}%`,
                        background: st.color,
                      }}
                    />
                  </span>
                  <b>{funnel.get(st.key) ?? 0}</b>
                </div>
              ))}
              <p className={s.TodayPage__empty} hidden={c.active > 0}>
                Активных лидов нет
              </p>
            </section>
            <section className={s.TodayPage__panel}>
              <h2>Дальше на неделе</h2>
              {g.week.length === 0 && (
                <p style={{ color: 'var(--muted)' }}>Шагов на ближайшие 7 дней нет.</p>
              )}
              {g.week.slice(0, WEEK_PREVIEW_COUNT).map((l) => (
                <button
                  key={l.id}
                  type="button"
                  className={s.TodayPage__week}
                  onClick={() => open(l.id)}
                >
                  <small>
                    {new Date(`${l.nextDate}T12:00`).toLocaleDateString('ru-RU', {
                      weekday: 'short',
                      day: '2-digit',
                      month: '2-digit',
                    })}
                    {l.nextTime ? `, ${l.nextTime}` : ''}
                  </small>
                  <b>{l.name}</b>
                  <span>
                    {stepLabel(l)}
                    {l.next ? ` · ${l.next}` : ''}
                  </span>
                </button>
              ))}
            </section>
          </aside>
        </div>
      )}
      <BulkBar ids={sel.ids} onClear={sel.clear} />
    </>
  );
}
