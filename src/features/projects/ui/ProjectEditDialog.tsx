import { useState, type FormEvent } from 'react';
import { LIMITS } from '../../../server/config/limits';
import { PROJECT_LIMITS } from '../../../server/config/project';
import type { IProject } from '../../../server/domain/project';
import Button, { ui } from '../../../shared/ui/Button';
import Modal from '../../../shared/ui/Modal';
import { useLeads } from '../../leads/queries';
import { usePatchProject } from '../queries';
import s from './Form.module.scss';

interface IProjectEditDialogProps {
  project: IProject;
  open: boolean;
  onClose: () => void;
}

/** Окно «Изменить проект»: название, клиент, срок, лид, заметка. Этапы и деньги правятся отдельно. */
export default function ProjectEditDialog({ project, open, onClose }: IProjectEditDialogProps) {
  return (
    <Modal open={open} onOpenChange={(o) => !o && onClose()} title="Изменить проект">
      <EditForm project={project} onClose={onClose} />
    </Modal>
  );
}

function EditForm({ project, onClose }: { project: IProject; onClose: () => void }) {
  const patch = usePatchProject();
  const leads = useLeads();
  const [v, setV] = useState({
    name: project.name,
    client: project.client,
    what: project.what,
    due: project.due,
    note: project.note,
    leadId: project.leadId ?? '',
  });
  const put = (key: keyof typeof v) => (e: { target: { value: string } }) =>
    setV((old) => ({ ...old, [key]: e.target.value }));
  const noName = !v.name.trim();

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (noName || patch.isPending) return;
    patch.mutate(
      { id: project.id, patch: { ...v, name: v.name.trim(), leadId: v.leadId || null } },
      { onSuccess: onClose },
    );
  };

  return (
    <form className={s.Form__form} onSubmit={submit} noValidate>
      <label className={s.Form__field}>
        <span>Название проекта</span>
        <input
          className={ui.Button__input}
          maxLength={PROJECT_LIMITS.TITLE}
          aria-invalid={noName || undefined}
          value={v.name}
          onChange={put('name')}
        />
        {noName && <span className={ui.Button__err}>Укажите название</span>}
      </label>
      <div className={s.Form__row}>
        <label className={s.Form__field}>
          <span>Как зовут клиента</span>
          <input
            className={ui.Button__input}
            maxLength={PROJECT_LIMITS.CLIENT}
            value={v.client}
            onChange={put('client')}
          />
        </label>
        <label className={s.Form__field}>
          <span>Что делаем</span>
          <input
            className={ui.Button__input}
            maxLength={PROJECT_LIMITS.TITLE}
            value={v.what}
            onChange={put('what')}
          />
        </label>
      </div>
      <div className={s.Form__row}>
        <label className={s.Form__field}>
          <span>Срок сдачи</span>
          <input type="date" className={ui.Button__input} value={v.due} onChange={put('due')} />
        </label>
        <label className={s.Form__field}>
          <span>Лид (отсюда берётся WhatsApp)</span>
          <select className={ui.Button__input} value={v.leadId} onChange={put('leadId')}>
            <option value="">Без лида</option>
            {(leads.data ?? []).map((l) => (
              <option key={l.id} value={l.id}>
                {l.name || 'Без имени'}
              </option>
            ))}
          </select>
        </label>
      </div>
      <label className={s.Form__field}>
        <span>Заметка (пароли сюда не пишите)</span>
        <textarea
          className={ui.Button__input}
          maxLength={LIMITS.LONG}
          value={v.note}
          onChange={put('note')}
        />
      </label>
      <div className={s.Form__actions}>
        <Button variant="soft" onClick={onClose}>
          Отмена
        </Button>
        <Button type="submit" variant="primary" loading={patch.isPending}>
          Сохранить
        </Button>
      </div>
    </form>
  );
}
