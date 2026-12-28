import Button from '../../../shared/ui/Button';
import Modal from '../../../shared/ui/Modal';
import form from '../ui/Form.module.scss';
import type { TNoteEdit } from '../useNoteEdit';

/** Уходят с несохранённой заметкой: сохранить, вернуться (крестик) или бросить правку. */
export default function NoteLeaveDialog({ edit }: { edit: TNoteEdit }) {
  return (
    <Modal
      open={edit.asking}
      onOpenChange={(o) => !o && edit.stay()}
      title="Сохранить изменения?"
      size="sm"
    >
      <div className={form.Form__form}>
        <p>В заметке остался несохранённый текст.</p>
        <div className={form.Form__actions}>
          <Button variant="soft" disabled={edit.saving} onClick={edit.stop}>
            Не сохранять
          </Button>
          <Button variant="primary" loading={edit.saving} onClick={edit.save}>
            Сохранить
          </Button>
        </div>
      </div>
    </Modal>
  );
}
