import { useState } from 'react';
import {
  cleanDigits,
  COUNTRY_CODE_LENGTH,
  countryOf,
  formatPhone,
  isCompletePhone,
  type TCountry,
} from '../lib/phone';
import { ui } from './Button';
import s from './PhoneField.module.scss';

interface IPhoneFieldProps {
  /** Цифры с кодом страны или пустая строка. */
  value: string;
  onChange: (digits: string) => void;
  label: string;
  autoFocus?: boolean;
  onEnter?: () => void;
  onEscape?: () => void;
}

/** Номер с готовым кодом: +7 или +994, только цифры, подсказка, если номер неполный. */
export default function PhoneField({
  value,
  onChange,
  label,
  autoFocus,
  onEnter,
  onEscape,
}: IPhoneFieldProps) {
  const [country, setCountry] = useState<TCountry>(countryOf(value));
  const bad = !isCompletePhone(value);
  const pick = (c: TCountry) => {
    setCountry(c);
    onChange(value ? cleanDigits(value.slice(COUNTRY_CODE_LENGTH[countryOf(value)]), c) : '');
  };
  return (
    <div>
      <div className={s.PhoneField__wrap}>
        <div className={s.PhoneField__codes} role="group" aria-label="Код страны">
          {(['7', '994'] as const).map((c) => (
            <button key={c} type="button" aria-pressed={country === c} onClick={() => pick(c)}>
              +{c}
            </button>
          ))}
        </div>
        <input
          className={ui.Button__input}
          type="tel"
          inputMode="tel"
          autoComplete="off"
          aria-label={label}
          aria-invalid={bad}
          autoFocus={autoFocus}
          placeholder={country === '7' ? '+7 900 000-00-00' : '+994 50 123 45 67'}
          value={formatPhone(value)}
          onChange={(e) => onChange(cleanDigits(e.target.value, country))}
          onKeyDown={(e) => {
            if (e.key === 'Enter') onEnter?.();
            if (e.key === 'Escape') onEscape?.();
          }}
        />
      </div>
      {bad && (
        <div className={ui.Button__err}>
          Номер неполный: нужно {country === '7' ? '10 цифр после +7' : '9 цифр после +994'}.
        </div>
      )}
    </div>
  );
}
