import { useEffect, useRef, useState } from 'react';
import { CHECK_ANIM_MS } from '../../../shared/config/ui';
import Icon from '../../../shared/ui/Icon';
import s from './CheckBox.module.scss';

interface ICheckBoxProps {
  checked: boolean;
  label: string;
  onChange: (checked: boolean) => void;
}

/** Галочка дела: сначала закрашивается, потом срабатывает, иначе строка пропадала бы без следа. */
export default function CheckBox({ checked, label, onChange }: ICheckBoxProps) {
  const [closing, setClosing] = useState(false);
  const timer = useRef(0);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  const on = checked || closing;
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={on}
      aria-label={label}
      className={s.CheckBox__btn}
      onClick={(e) => {
        e.stopPropagation();
        if (closing) return;
        if (checked) return onChange(false);
        setClosing(true);
        timer.current = window.setTimeout(() => {
          setClosing(false);
          onChange(true);
        }, CHECK_ANIM_MS);
      }}
    >
      <span>
        <Icon name="check" size={15} />
      </span>
    </button>
  );
}
