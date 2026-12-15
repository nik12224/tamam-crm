import { describe, expect, it } from 'vitest';
import { passwordIssue, weakPasswordText } from './passwordRules';

describe('passwordIssue', () => {
  it('принимает нормальный пароль', () => {
    expect(passwordIssue('kofe-2026-ok', 'ivan')).toBe('');
  });
  it('отклоняет короткий пароль', () => {
    expect(passwordIssue('abc123', 'ivan')).toMatch(/короче 8/);
  });
  it('отклоняет пароль, равный логину, без учёта регистра', () => {
    expect(passwordIssue('IvanIvan', 'ivanivan')).toMatch(/логином/);
  });
  it('отклоняет пароль из одного-двух разных знаков', () => {
    expect(passwordIssue('aaaaaaaa', 'ivan')).toMatch(/простой/);
    expect(passwordIssue('abababab', 'ivan')).toMatch(/простой/);
  });
  it('отклоняет слишком длинный пароль', () => {
    expect(passwordIssue('x1'.repeat(70), 'ivan')).toMatch(/длиннее 128/);
  });
});

describe('weakPasswordText', () => {
  it('переводит коды сервера', () => {
    expect(weakPasswordText('too_short')).toMatch(/короче/);
    expect(weakPasswordText('same_as_old')).toMatch(/отличаться/);
    expect(weakPasswordText('something')).toMatch(/простой/);
  });
});
