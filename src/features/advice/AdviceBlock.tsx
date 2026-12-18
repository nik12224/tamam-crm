import { useNavigate } from 'react-router';
import type { TLeadDto } from '../../shared/api/types';
import Button from '../../shared/ui/Button';
import Icon from '../../shared/ui/Icon';
import { parseAdvice, type TAdviceLine } from './format';
import { useLeadAdvice, useRequestAdvice, type IAdviceDto } from './queries';
import s from './Advice.module.scss';

const when = (ms: number): string =>
  new Date(ms).toLocaleString('ru-RU', {
    day: 'numeric',
    month: 'long',
    hour: '2-digit',
    minute: '2-digit',
  });

/** Ответ совета: заголовки частей, пункты списком. Текст выводится как текст, без HTML. */
function AdviceText({ text }: { text: string }) {
  const blocks: { head?: TAdviceLine; lines: TAdviceLine[] }[] = [];
  for (const line of parseAdvice(text)) {
    if (line.kind === 'head' || blocks.length === 0) blocks.push({ lines: [] });
    const cur = blocks[blocks.length - 1]!;
    if (line.kind === 'head') cur.head = line;
    else cur.lines.push(line);
  }
  return (
    <div className={s.Advice__body}>
      {blocks.map((b, i) => (
        <section key={i}>
          {b.head?.kind === 'head' && <h4>{b.head.text}</h4>}
          {b.head?.kind === 'head' && b.head.rest && <p>{b.head.rest}</p>}
          {b.lines.some((l) => l.kind === 'item') && (
            <ul>{b.lines.map((l, j) => (l.kind === 'item' ? <li key={j}>{l.text}</li> : null))}</ul>
          )}
          {b.lines.map((l, j) => (l.kind === 'text' ? <p key={j}>{l.text}</p> : null))}
        </section>
      ))}
    </div>
  );
}

function Status({ advice, online }: { advice: IAdviceDto; online: boolean }) {
  if (advice.status === 'waiting')
    return (
      <p className={s.Advice__text} role="status">
        {online
          ? 'Совет в очереди, помощник сейчас возьмёт его.'
          : 'Помощник на компьютере выключен. Совет сделается, когда вы его запустите.'}
      </p>
    );
  return (
    <div className={s.Advice__thinking} role="status">
      <i />
      <i />
      <i />
      Claude думает над советом…
    </div>
  );
}

/**
 * «Совет» в карточке лида: нейросеть человека смотрит карточку и историю лида и говорит,
 * что происходит и что делать дальше. Готовый совет приходит сам через живое обновление.
 */
export default function AdviceBlock({ lead }: { lead: TLeadDto }) {
  const navigate = useNavigate();
  const q = useLeadAdvice(lead.id);
  const ask = useRequestAdvice(lead.id);
  const advice = q.data?.advice ?? null;
  const helper = q.data?.helper ?? { has: false, online: false };
  const busy = advice?.status === 'waiting' || advice?.status === 'thinking';
  const stale = advice?.status === 'done' && lead.updated > advice.leadUpdated;

  return (
    <section
      className={s.Advice__card}
      data-status={advice?.status ?? 'none'}
      aria-labelledby="advice-title"
    >
      <div className={s.Advice__head}>
        <h3 id="advice-title">
          <Icon name="ai" size={18} />
          Совет нейросети
        </h3>
        {helper.has && (
          <span className={s.Advice__dot} data-online={helper.online}>
            {helper.online ? 'Помощник онлайн' : 'Помощник выключен'}
          </span>
        )}
      </div>

      {!q.data ? null : !helper.has && !advice ? (
        <>
          <p className={s.Advice__text}>
            Нейросеть посмотрит карточку и историю лида и скажет, что происходит, какая боль у
            клиента и что делать дальше. Совет готовит ваш Claude через помощника на компьютере.
          </p>
          <div className={s.Advice__actions}>
            <Button size="sm" variant="primary" onClick={() => navigate('/ai#helper')}>
              Подключить помощника
            </Button>
          </div>
        </>
      ) : (
        <>
          {advice && busy && <Status advice={advice} online={helper.online} />}
          {advice?.status === 'error' && (
            <p className={s.Advice__error} role="alert">
              {advice.error || 'Не получилось.'}
            </p>
          )}
          {advice?.status === 'done' && (
            <>
              <AdviceText text={advice.result} />
              <div className={s.Advice__meta}>
                <span>Совет от {when(advice.done ?? advice.created)}</span>
                {stale && <span className={s.Advice__stale}>Лид изменился после совета</span>}
              </div>
            </>
          )}
          {!advice && (
            <p className={s.Advice__text}>
              Нейросеть посмотрит карточку и историю лида и скажет, что делать дальше.
            </p>
          )}
          {!busy && (
            <div className={s.Advice__actions}>
              <Button
                size="sm"
                variant={advice?.status === 'done' && !stale ? 'default' : 'primary'}
                loading={ask.isPending}
                onClick={() => ask.mutate()}
              >
                {advice?.status === 'error'
                  ? 'Повторить'
                  : advice?.status === 'done'
                    ? 'Обновить совет'
                    : 'Получить совет'}
              </Button>
            </div>
          )}
        </>
      )}
    </section>
  );
}
