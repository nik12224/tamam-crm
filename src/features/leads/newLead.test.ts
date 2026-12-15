import { describe, expect, it } from 'vitest';
import { nameError } from './newLead';

describe('nameError', () => {
  it('пустое имя не проходит', () => {
    expect(nameError('')).toBe('Укажите название или имя');
    expect(nameError('   ')).toBe('Укажите название или имя');
  });
  it('цифры в имени не проходят', () => {
    expect(nameError('Автосервис 24')).toBe('В названии не должно быть цифр');
  });
  it('слишком длинное имя не проходит', () => {
    expect(nameError('а'.repeat(201))).toContain('Не длиннее');
  });
  it('обычное название проходит', () => {
    expect(nameError('Кофейня «Зерно»')).toBe('');
    expect(nameError('  Ахмад  ')).toBe('');
  });
});
