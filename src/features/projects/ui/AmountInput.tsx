import { PROJECT_LIMITS } from '../../../server/config/project';
import { ui } from '../../../shared/ui/Button';

interface IAmountInputProps {
  value: number;
  onChange: (rub: number) => void;
  invalid?: boolean;
}

/** Сумма в рублях: только цифры, пробелы между тысячами ставятся сами. */
export default function AmountInput({ value, onChange, invalid }: IAmountInputProps) {
  return (
    <input
      className={ui.Button__input}
      inputMode="numeric"
      autoComplete="off"
      placeholder="25 000"
      aria-label="Сумма, рублей"
      aria-invalid={invalid || undefined}
      value={value ? value.toLocaleString('ru-RU') : ''}
      onChange={(e) =>
        onChange(Math.min(Number(e.target.value.replace(/\D/g, '')), PROJECT_LIMITS.AMOUNT))
      }
    />
  );
}
