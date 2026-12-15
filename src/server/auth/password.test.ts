import { describe, expect, it } from 'vitest';
import { DUMMY_HASH, hashPassword, passwordProblem, verifyPassword } from './password';

describe('пароли', () => {
  it('верный пароль подходит, неверный нет', async () => {
    const hash = await hashPassword('Кофе-и-сайты-2026', 1000);
    expect(await verifyPassword('Кофе-и-сайты-2026', hash)).toBe(true);
    expect(await verifyPassword('Кофе-и-сайты-2027', hash)).toBe(false);
    expect(await verifyPassword('', hash)).toBe(false);
  });

  it('у одного пароля каждый раз другой хеш (случайная соль)', async () => {
    expect(await hashPassword('одинаковый-пароль', 1000)).not.toBe(
      await hashPassword('одинаковый-пароль', 1000),
    );
  });

  it('число итераций читается из самого хеша', async () => {
    const weak = await hashPassword('пароль-для-теста', 500);
    const strong = await hashPassword('пароль-для-теста', 2000);
    expect(weak.split('$')[2]).toBe('500');
    expect(await verifyPassword('пароль-для-теста', weak)).toBe(true);
    expect(await verifyPassword('пароль-для-теста', strong)).toBe(true);
  });

  it('мусор вместо хеша не подходит и не роняет сервер', async () => {
    for (const bad of ['', 'plain', 'pbkdf2$sha256$abc$x$y', 'pbkdf2$sha256$100$%%%$%%%'])
      expect(await verifyPassword('любой', bad)).toBe(false);
    expect(await verifyPassword('любой', DUMMY_HASH)).toBe(false);
  });

  it('правила нового пароля', () => {
    expect(passwordProblem('короткий', 'zaur')).toBeNull();
    expect(passwordProblem('коротко', 'zaur')).toBe('too_short');
    expect(passwordProblem('x'.repeat(129), 'zaur')).toBe('too_long');
    expect(passwordProblem('ZAUR-ZAUR'.slice(0, 4).repeat(2), 'zaurzaur')).toBe('same_as_login');
    expect(passwordProblem('aaaaaaaaaa', 'zaur')).toBe('too_simple');
    expect(passwordProblem('abababababab', 'zaur')).toBe('too_simple');
  });
});
