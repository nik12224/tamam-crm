import { useEffect, useRef } from 'react';
import { LIMITS } from '../../../server/config/limits';
import { NOTE_LEFT_FROM } from '../../../shared/config/ui';
import Button, { ui } from '../../../shared/ui/Button';
import Icon from '../../../shared/ui/Icon';
import { noteParts } from '../noteText';
import type { TNoteEdit } from '../useNoteEdit';
import s from './NoteBlock.module.scss';

interface INoteBlockProps {
  note: string;
  edit: TNoteEdit;
}

/** Заметка проекта: видна всегда, правится на месте. Правила правки в useNoteEdit. */
export default function NoteBlock({ note, edit }: INoteBlockProps) {
  return (
    <section className={s.NoteBlock__box} aria-label="Заметка" data-note>
      <div className={s.NoteBlock__head}>
        <h3>Заметка</h3>
        {!edit.draft && note && (
          <Button icon variant="soft" size="sm" aria-label="Изменить заметку" onClick={edit.start}>
            <Icon name="edit" size={15} />
          </Button>
        )}
      </div>
      {edit.draft ? (
        <Editor edit={edit} text={edit.draft.text} />
      ) : note ? (
        // с клавиатуры правку открывает карандаш, нажатие на текст это быстрый путь
        <div
          className={s.NoteBlock__text}
          onClick={(e) => {
            const onLink = e.target instanceof Element && e.target.closest('a');
            // ссылку открывают, выделенный текст копируют: правку не включаем
            if (!onLink && !getSelection()?.toString()) edit.start();
          }}
        >
          <Linked text={note} />
        </div>
      ) : (
        <button type="button" className={s.NoteBlock__empty} onClick={edit.start}>
          Добавить заметку: решения, ответы клиента
        </button>
      )}
    </section>
  );
}

function Linked({ text }: { text: string }) {
  return noteParts(text).map((p, i) =>
    p.href ? (
      <a key={i} href={p.href} target="_blank" rel="noreferrer">
        {p.text}
      </a>
    ) : (
      p.text
    ),
  );
}

function Editor({ edit, text }: { edit: TNoteEdit; text: string }) {
  const actions = useRef<HTMLDivElement>(null);
  const left = LIMITS.LONG - text.length;

  // Клавиатура телефона закрывает низ карточки: даём прокрутке место и показываем кнопки над ней
  useEffect(() => {
    const view = window.visualViewport;
    const scroll = actions.current?.closest<HTMLElement>('[role="tabpanel"]');
    if (!view || !scroll) return;
    const fit = () => {
      const hidden = Math.max(0, window.innerHeight - view.height - view.offsetTop);
      scroll.style.setProperty('--kb', `${hidden}px`);
      if (hidden > 0) actions.current?.scrollIntoView({ block: 'nearest' });
    };
    view.addEventListener('resize', fit);
    return () => {
      view.removeEventListener('resize', fit);
      scroll.style.removeProperty('--kb');
    };
  }, []);

  return (
    <>
      {/* копия текста в data-value растягивает поле по высоте, см. стили */}
      <div className={s.NoteBlock__grow} data-value={`${text} `}>
        <textarea
          className={ui.Button__input}
          autoFocus
          maxLength={LIMITS.LONG}
          placeholder="Решения, ответы клиента"
          aria-label="Текст заметки"
          value={text}
          readOnly={edit.saving}
          onFocus={(e) => e.target.setSelectionRange(text.length, text.length)}
          onChange={(e) => edit.change(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Escape' && !edit.saving) edit.stop();
            if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) edit.save();
          }}
        />
      </div>
      <p className={s.NoteBlock__hint}>
        <span>Пароли сюда не пишите, для них есть «Доступы»</span>
        {left < NOTE_LEFT_FROM && <span>Осталось {left}</span>}
      </p>
      {edit.theirs === null ? (
        <>
          {edit.error && (
            <p className={s.NoteBlock__error} role="alert">
              Не сохранилось. {edit.error} Текст на месте.
            </p>
          )}
          <div className={s.NoteBlock__actions} ref={actions}>
            <Button variant="primary" loading={edit.saving} onClick={edit.save}>
              {!edit.saving && <Icon name="check" size={16} />}
              {edit.error ? 'Повторить' : 'Сохранить'}
            </Button>
            <Button variant="soft" disabled={edit.saving} onClick={edit.stop}>
              Отмена
            </Button>
          </div>
        </>
      ) : (
        <div className={s.NoteBlock__conflict} role="alert">
          <b>Пока вы писали, заметку изменили в другом месте</b>
          <div className={s.NoteBlock__theirs}>
            <small>Сейчас в CRM:</small>
            {edit.theirs ? <Linked text={edit.theirs} /> : 'пусто'}
          </div>
          <div className={s.NoteBlock__actions} ref={actions}>
            <Button variant="primary" loading={edit.saving} onClick={edit.saveMine}>
              Сохранить моё
            </Button>
            <Button disabled={edit.saving} onClick={edit.stop}>
              Оставить то, что в CRM
            </Button>
          </div>
        </div>
      )}
    </>
  );
}
