import { useRef, useState } from 'react';
import { ui } from '../../../shared/ui/Button';
import s from './LeadPanel.module.scss';
import { INLINE_FIELD_MAX } from '../../../shared/config/ui';

interface IInlineFieldProps {
  label: string;
  value: string;
  onSave: (v: string) => void;
  multiline?: boolean;
  placeholder?: string;
  maxLength?: number;
  /** Текст ошибки или пустая строка. */
  validate?: (v: string) => string;
}

/** Поле «ключ: значение»: клик открывает ввод, Enter или выход из поля сохраняет, Esc отменяет. */
export default function InlineField({
  label,
  value,
  onSave,
  multiline,
  placeholder = 'Добавить',
  maxLength = INLINE_FIELD_MAX,
  validate,
}: IInlineFieldProps) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(value);
  const [error, setError] = useState('');
  // поле уже закрыто (Enter, Esc или потеря фокуса): повторный commit от blur не должен ничего слать
  const closed = useRef(false);

  const start = () => {
    closed.current = false;
    setDraft(value);
    setError('');
    setEditing(true);
  };
  const commit = () => {
    if (closed.current) return;
    const v = draft.trim();
    const err = validate?.(v) ?? '';
    if (err) return setError(err);
    closed.current = true;
    setEditing(false);
    if (v !== value) onSave(v);
  };
  const cancel = () => {
    closed.current = true;
    setEditing(false);
  };

  return (
    <div className={s.LeadPanel__field}>
      <span className={s.LeadPanel__fkey}>{label}</span>
      {editing ? (
        <div className={s.LeadPanel__fedit}>
          {multiline ? (
            <textarea
              className={ui.Button__input}
              autoFocus
              maxLength={maxLength}
              aria-label={label}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onBlur={commit}
              onKeyDown={(e) => {
                if (e.key === 'Escape') {
                  // Esc отменяет правку поля, но не должен закрывать всю карточку
                  e.stopPropagation();
                  cancel();
                }
                if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) commit();
              }}
            />
          ) : (
            <input
              className={ui.Button__input}
              autoFocus
              maxLength={maxLength}
              aria-label={label}
              aria-invalid={!!error}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onBlur={commit}
              onKeyDown={(e) => {
                if (e.key === 'Enter') commit();
                if (e.key === 'Escape') {
                  // Esc отменяет правку поля, но не должен закрывать всю карточку
                  e.stopPropagation();
                  cancel();
                }
              }}
            />
          )}
          {error && <div className={ui.Button__err}>{error}</div>}
        </div>
      ) : (
        <button
          type="button"
          className={`${s.LeadPanel__fval} ${value ? '' : s.LeadPanel__fempty}`}
          onClick={start}
          aria-label={`${label}: ${value || 'пусто'}. Изменить`}
        >
          {value || placeholder}
        </button>
      )}
    </div>
  );
}
