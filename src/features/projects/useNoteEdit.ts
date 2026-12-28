import { useEffect, useRef, useState, type MouseEvent, type PointerEvent } from 'react';
import { useBlocker, type Location } from 'react-router';
import type { IProject } from '../../server/domain/project';
import { changedNote, useSaveNote } from './queries';

/** Метка блока заметки: нажатия внутри него не считаются уходом. */
export const NOTE_ATTR = 'data-note';

const inNote = (t: EventTarget | null) => t instanceof Element && !!t.closest(`[${NOTE_ATTR}]`);

/** Экран, открытый проект и вкладка: с несохранённой заметкой отсюда не уходим молча. */
const placeOf = ({ pathname, search }: Location) => {
  const p = new URLSearchParams(search);
  return [pathname, p.get('project'), p.get('tab')].join('|');
};

interface IDraft {
  /** Заметка, с которой начали. */
  base: string;
  text: string;
}

/**
 * Правка заметки проекта. Живёт выше вкладок, чтобы текст пережил любой вопрос. Уйти с
 * несохранённым текстом (закрыть карточку, сменить вкладку, нажать «Назад») не даёт useBlocker.
 */
export function useNoteEdit(project: IProject) {
  const save = useSaveNote(project.id);
  const [draft, setDraft] = useState<IDraft | null>(null);
  /** Заметку изменили, пока её правили здесь: что сейчас на сервере. */
  const [theirs, setTheirs] = useState<string | null>(null);
  const [outside, setOutside] = useState(false);
  const pressedInside = useRef(false);

  const dirty = draft !== null && draft.text.trim() !== draft.base;
  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) =>
      dirty && placeOf(currentLocation) !== placeOf(nextLocation),
  );

  // сохранили или отказались от правки: идём туда, куда человек и собирался
  useEffect(() => {
    if (!dirty && blocker.state === 'blocked') blocker.proceed();
  }, [dirty, blocker]);

  // закрывают или обновляют страницу: спросит сам браузер
  useEffect(() => {
    if (!dirty) return;
    const ask = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', ask);
    return () => window.removeEventListener('beforeunload', ask);
  }, [dirty]);

  const stop = () => {
    setDraft(null);
    setTheirs(null);
    setOutside(false);
    save.reset();
  };
  const stay = () => {
    setOutside(false);
    if (blocker.state === 'blocked') blocker.reset();
  };
  const send = (noteWas: string) => {
    if (!draft || save.isPending) return;
    if (!dirty) return stop();
    save.mutate(
      { note: draft.text.trim(), noteWas },
      {
        onSuccess: stop,
        onError: (err) => {
          stay();
          setTheirs(changedNote(err));
        },
      },
    );
  };

  return {
    draft,
    theirs,
    saving: save.isPending,
    error: theirs === null && save.error ? save.error.message : '',
    asking: dirty && (outside || blocker.state === 'blocked'),
    start: () => {
      const base = project.note.trim();
      setDraft({ base, text: base });
    },
    change: (text: string) => setDraft((d) => d && { ...d, text }),
    save: () => send(draft?.base ?? ''),
    /** Сохранить своё поверх чужой правки: человек видел оба текста. */
    saveMine: () => send(theirs ?? ''),
    stop,
    stay,
    /** Сменили вкладку, ничего не поменяв: поле закрывается само. */
    stopIfSame: () => {
      if (draft && !dirty) stop();
    },
    /** Нажали мимо поля: без правок просто закрываем, с правками спрашиваем. */
    guard: {
      onPointerDownCapture: (e: PointerEvent) => {
        pressedInside.current = inNote(e.target);
      },
      onClickCapture: (e: MouseEvent) => {
        // выделяли текст и отпустили мышь за полем: это не уход
        if (!draft || pressedInside.current || inNote(e.target)) return;
        if (!dirty) return stop();
        e.preventDefault();
        e.stopPropagation();
        setOutside(true);
      },
    },
  };
}

export type TNoteEdit = ReturnType<typeof useNoteEdit>;
