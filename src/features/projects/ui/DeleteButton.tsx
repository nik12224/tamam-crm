import { useState } from 'react';
import Button from '../../../shared/ui/Button';
import s from './Form.module.scss';

/** Удаление в два нажатия: пароль, срок или файл потом не вернуть. */
export default function DeleteButton({
  loading,
  onDelete,
}: {
  loading: boolean;
  onDelete: () => void;
}) {
  const [sure, setSure] = useState(false);
  return (
    <Button
      className={s.Form__left}
      variant="danger"
      loading={loading}
      onBlur={() => setSure(false)}
      onClick={() => (sure ? onDelete() : setSure(true))}
    >
      {sure ? 'Точно удалить?' : 'Удалить'}
    </Button>
  );
}
