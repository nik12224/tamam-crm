import * as Dialog from '@radix-ui/react-dialog';
import * as Tabs from '@radix-ui/react-tabs';
import { useState } from 'react';
import type { IProject } from '../../../server/domain/project';
import Button from '../../../shared/ui/Button';
import Icon from '../../../shared/ui/Icon';
import Modal from '../../../shared/ui/Modal';
import PopSheet from '../../../shared/ui/PopSheet';
import PanelContent from '../../leads/panel/PanelContent';
import { useLeads } from '../../leads/queries';
import WaButton from '../../leads/ui/WaButton';
import { currentStage, dayShort, moneyOf, rubles, turnOf } from '../model';
import { useDeleteProject, useProjects } from '../queries';
import form from '../ui/Form.module.scss';
import Pill from '../ui/Pill';
import ProjectEditDialog from '../ui/ProjectEditDialog';
import Road from '../ui/Road';
import StageDoneDialog from '../ui/StageDoneDialog';
import StagesDialog from '../ui/StagesDialog';
import TaskDialog, { type ITaskDraft } from '../ui/TaskDialog';
import { useOpenProject, type TProjectTab } from '../useOpenProject';
import { useNoteEdit } from '../useNoteEdit';
import { useDueRenewals } from '../useRenewals';
import AccessTab from './AccessTab';
import FileTab from './FileTab';
import MoneyBlock from './MoneyBlock';
import NoteBlock from './NoteBlock';
import NoteLeaveDialog from './NoteLeaveDialog';
import ProjectHistory from './ProjectHistory';
import s from './ProjectPanel.module.scss';
import RenewalTab from './RenewalTab';
import StagePath from './StagePath';
import WaitBlock from './WaitBlock';

/** Проект: панель справа на компьютере, весь экран на телефоне. Открывается по ?project=id. */
export default function ProjectPanel() {
  const { openId, close } = useOpenProject();
  const { data, isPending } = useProjects();
  const project = openId ? data.items.find((p) => p.id === openId) : undefined;
  return (
    <Dialog.Root open={!!openId} onOpenChange={(o) => !o && close()}>
      <Dialog.Portal>
        <Dialog.Overlay className={s.ProjectPanel__overlay} data-glass-skip />
        <PanelContent
          className={s.ProjectPanel__panel}
          aria-describedby={undefined}
          onEscapeKeyDown={(e) => {
            // свайп вниз шлёт Esc с самого документа: у него нет closest
            if (e.target instanceof Element && e.target.closest('input, textarea'))
              e.preventDefault();
          }}
        >
          {project ? (
            <ProjectBody key={project.id} project={project} onClose={close} />
          ) : (
            <div className={s.ProjectPanel__empty}>
              <Dialog.Title>Проект</Dialog.Title>
              <p>{isPending ? 'Загружаю…' : 'Проект не найден: возможно, его удалили.'}</p>
              <Button onClick={close}>Закрыть</Button>
            </div>
          )}
        </PanelContent>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

const TAB_LABELS: [TProjectTab, string][] = [
  ['road', 'Дорога'],
  ['accesses', 'Доступы'],
  ['renewals', 'Продления'],
  ['files', 'Файлы'],
];

type TWindow = 'edit' | 'stages' | 'delete' | null;

function ProjectBody({ project, onClose }: { project: IProject; onClose: () => void }) {
  const { tab, setTab, toLead } = useOpenProject();
  const renewSoon = useDueRenewals().some((r) => r.renewal.projectId === project.id);
  const leads = useLeads();
  const remove = useDeleteProject();
  const [menu, setMenu] = useState(false);
  const [win, setWin] = useState<TWindow>(null);
  const [draft, setDraft] = useState<ITaskDraft | null>(null);
  const [before, setBefore] = useState<IProject | null>(null);
  const [history, setHistory] = useState(false);
  const note = useNoteEdit(project);
  // пока правят заметку, свайп вниз не тянет карточку
  const noSwipe = note.draft ? true : undefined;
  const lead = leads.data?.find((l) => l.id === project.leadId);
  const wa = lead?.phones.wa ?? '';
  const cur = currentStage(project);
  const turn = turnOf(project);
  const { total } = moneyOf([project]);
  const pick = (w: TWindow) => () => {
    setMenu(false);
    setWin(w);
  };

  return (
    <>
      <div className={s.ProjectPanel__head} data-no-swipe={noSwipe}>
        <div className={s.ProjectPanel__headText}>
          <Dialog.Title>{project.name}</Dialog.Title>
          <p className={s.ProjectPanel__muted}>
            {[
              project.what,
              total > 0 && rubles(total),
              project.due && `сдать ${dayShort(project.due)}`,
            ]
              .filter(Boolean)
              .join(' · ')}
          </p>
        </div>
        <PopSheet
          open={menu}
          onOpenChange={setMenu}
          title="Проект"
          trigger={
            <Button icon variant="soft" aria-label="Действия с проектом">
              <Icon name="more" size={18} />
            </Button>
          }
        >
          <button type="button" className={s.ProjectPanel__menu} onClick={pick('edit')}>
            <Icon name="edit" size={16} />
            Изменить проект
          </button>
          <button type="button" className={s.ProjectPanel__menu} onClick={pick('stages')}>
            <Icon name="sliders" size={16} />
            Поменять этапы
          </button>
          {lead && (
            <button type="button" className={s.ProjectPanel__menu} onClick={() => toLead(lead.id)}>
              <Icon name="user" size={16} />
              Карточка лида
            </button>
          )}
          <button
            type="button"
            className={s.ProjectPanel__menu}
            data-danger
            onClick={pick('delete')}
          >
            <Icon name="trash" size={16} />
            Удалить проект
          </button>
        </PopSheet>
        <Dialog.Close asChild>
          <Button icon variant="soft" aria-label="Закрыть проект">
            <Icon name="close" size={18} />
          </Button>
        </Dialog.Close>
      </div>

      <Tabs.Root
        className={s.ProjectPanel__tabs}
        data-no-swipe={noSwipe}
        value={tab}
        onValueChange={(v) => {
          note.stopIfSame();
          setTab(v as TProjectTab);
        }}
      >
        <Tabs.List className={s.ProjectPanel__tabList} aria-label="Разделы проекта">
          {TAB_LABELS.map(([key, label]) => (
            <Tabs.Trigger key={key} value={key}>
              {label}
              {key === 'renewals' && renewSoon && <i role="img" aria-label="скоро срок" />}
            </Tabs.Trigger>
          ))}
        </Tabs.List>
        <Tabs.Content value="accesses" className={s.ProjectPanel__scroll}>
          <AccessTab project={project} />
        </Tabs.Content>
        <Tabs.Content value="renewals" className={s.ProjectPanel__scroll}>
          <RenewalTab project={project} />
        </Tabs.Content>
        <Tabs.Content value="files" className={s.ProjectPanel__scroll}>
          <FileTab project={project} />
        </Tabs.Content>
        <Tabs.Content value="road" className={s.ProjectPanel__scroll} {...note.guard}>
          <section className={s.ProjectPanel__box} aria-label="Дорога проекта">
            <Pill tone={turn.tone}>{turn.text}</Pill>
            <Road project={project} />
          </section>
          <WaitBlock project={project} wa={wa} />
          <MoneyBlock project={project} />
          <NoteBlock note={project.note} edit={note} />
          <h3 className={s.ProjectPanel__title}>Все этапы</h3>
          <StagePath project={project} onTask={setDraft} />
          <button
            type="button"
            className={s.ProjectPanel__more}
            aria-expanded={history}
            onClick={() => setHistory((v) => !v)}
          >
            История проекта
            <span data-open={history}>
              <Icon name="down" size={16} />
            </span>
          </button>
          {history && <ProjectHistory projectId={project.id} />}
        </Tabs.Content>
      </Tabs.Root>

      {tab === 'road' && (
        <div className={s.ProjectPanel__foot} data-no-swipe={noSwipe} {...note.guard}>
          {lead && <WaButton wa={wa} size="md" label={cur ? undefined : 'WhatsApp'} />}
          {cur ? (
            <Button variant="primary" onClick={() => setBefore(project)}>
              <Icon name="check" size={18} />
              Этап готов
            </Button>
          ) : (
            <span className={s.ProjectPanel__muted}>Проект закончен</span>
          )}
        </div>
      )}

      <NoteLeaveDialog edit={note} />
      <StageDoneDialog project={project} before={before} onClose={() => setBefore(null)} />
      <TaskDialog draft={draft} onClose={() => setDraft(null)} />
      <ProjectEditDialog project={project} open={win === 'edit'} onClose={() => setWin(null)} />
      <StagesDialog project={project} open={win === 'stages'} onClose={() => setWin(null)} />
      <Modal
        open={win === 'delete'}
        onOpenChange={(o) => !o && setWin(null)}
        title="Удалить проект?"
        size="sm"
      >
        <div className={form.Form__form}>
          <p>
            «{project.name}» пропадёт вместе с этапами, задачами, оплатами, доступами, продлениями,
            файлами и историей. Вернуть нельзя. Лид останется.
          </p>
          <div className={form.Form__actions}>
            <Button variant="soft" onClick={() => setWin(null)}>
              Отмена
            </Button>
            <Button
              variant="danger"
              loading={remove.isPending}
              onClick={() => remove.mutate(project.id, { onSuccess: onClose })}
            >
              Удалить
            </Button>
          </div>
        </div>
      </Modal>
    </>
  );
}
