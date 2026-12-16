import Button from '../../../shared/ui/Button';
import type { IDuplicateRef } from '../duplicates';
import s from './NewLeadDialog.module.scss';

/** Предупреждение «такой номер уже есть». Не запрещает: лид можно сохранить всё равно. */
export default function DuplicateNotice({
  lead,
  onOpen,
}: {
  lead: IDuplicateRef;
  onOpen: (id: string) => void;
}) {
  return (
    <div className={s.NewLeadDialog__dup} role="alert">
      <span>
        Этот номер уже есть у лида {lead.name ? `«${lead.name}»` : 'в вашей базе'}. Возможно, это
        дубликат.
      </span>
      {lead.id && (
        <Button type="button" size="sm" variant="soft" onClick={() => onOpen(lead.id)}>
          Открыть лида
        </Button>
      )}
    </div>
  );
}
