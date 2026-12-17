import type { TLeadDto } from '../../../shared/api/types';
import Button from '../../../shared/ui/Button';
import Icon from '../../../shared/ui/Icon';
import { toast } from '../../../shared/ui/toast';
import { aiFoundOf, sourceUrl } from '../aiFound';
import { useBulk } from '../queries';
import s from './AiFoundNotice.module.scss';

/** Плашка в карточке: лида нашла нейросеть. Телефоны и ссылки могут быть неточными, их надо проверить. */
export default function AiFoundNotice({ lead }: { lead: TLeadDto }) {
  const bulk = useBulk();
  const found = aiFoundOf(lead);
  if (!found) return null;
  const url = sourceUrl(found.source);
  return (
    <section className={s.AiFoundNotice} aria-label="Найден нейросетью">
      <Icon name="alert" size={18} />
      <div>
        <b>Найден нейросетью{found.by ? ` (${found.by})` : ''}</b>
        <p>
          Нейросеть может ошибиться в телефоне, названии или ссылках. Проверьте и нажмите «Всё
          верно».
        </p>
        {found.source &&
          (url ? (
            <a href={url} target="_blank" rel="noopener noreferrer">
              Открыть источник
              <Icon name="external" size={13} />
            </a>
          ) : (
            <small>Источник: {found.source}</small>
          ))}
      </div>
      <Button
        size="sm"
        variant="primary"
        loading={bulk.isPending}
        onClick={() =>
          bulk.mutate(
            { action: 'confirm', ids: [lead.id] },
            { onSuccess: () => toast.show('Лид проверен') },
          )
        }
      >
        Всё верно
      </Button>
    </section>
  );
}
