import { describe, expect, it } from 'vitest';
import { compareVersions, kindOf, parseChangelog, releasesToShow } from './changelog';

const RAW = `# Что нового

## 1.14.1 | 2026-12-20
- Исправили звук.

## 1.14.0 | 2026-12-18
- Мастер.
- Экскурсия.

## 1.13.0 | 2026-12-10
- Кнопки Telegram.
`;

describe('журнал изменений', () => {
  const all = parseChangelog(RAW);

  it('разбирает записи и строки, свежие первыми', () => {
    expect(all.map((r) => r.version)).toEqual(['1.14.1', '1.14.0', '1.13.0']);
    expect(all[1]).toEqual({
      version: '1.14.0',
      date: '2026-12-18',
      notes: ['Мастер.', 'Экскурсия.'],
    });
  });

  it('сравнивает версии по числам, а не по строкам', () => {
    expect(compareVersions('1.14.0', '1.9.0')).toBeGreaterThan(0);
    expect(compareVersions('1.14.0', '1.14.0')).toBe(0);
    expect(compareVersions('2.0.0', '1.99.99')).toBeGreaterThan(0);
  });

  it('определяет вид версии', () => {
    expect(kindOf('2.0.0')).toBe('major');
    expect(kindOf('1.15.0')).toBe('minor');
    expect(kindOf('1.14.1')).toBe('patch');
  });

  it('окно открывается на минорной и мажорной, на патче нет', () => {
    expect(releasesToShow('1.13.0', '1.14.0', all).map((r) => r.version)).toEqual(['1.14.0']);
    expect(releasesToShow('1.14.0', '1.14.1', all)).toEqual([]);
    expect(releasesToShow('1.14.0', '1.14.0', all)).toEqual([]);
    // минорная и патч за один раз: показываем обе записи
    expect(releasesToShow('1.13.0', '1.14.1', all).map((r) => r.version)).toEqual([
      '1.14.1',
      '1.14.0',
    ]);
  });

  it('если человек ещё ничего не видел, показываем самую свежую минорную', () => {
    expect(releasesToShow(null, '1.14.1', all).map((r) => r.version)).toEqual(['1.14.0']);
  });

  it('после нажатия «Обновить» показывает и исправления', () => {
    expect(releasesToShow('1.14.0', '1.14.1', all, true).map((r) => r.version)).toEqual(['1.14.1']);
    expect(releasesToShow(null, '1.14.1', all, true).map((r) => r.version)).toEqual(['1.14.1']);
    expect(releasesToShow('1.14.1', '1.14.1', all, true)).toEqual([]);
  });

  it('не показывает записи новее текущей версии', () => {
    expect(releasesToShow('1.13.0', '1.13.0', all)).toEqual([]);
  });
});

describe('новая сборка на сервере', () => {
  it('новее только сборка с большим временем', async () => {
    const { isNewerBuild } = await import('./latest');
    const at = (b: string) => ({ version: '1.14.0', build: b, builtAt: Number(b) });
    expect(isNewerBuild(at('200'), '100')).toBe(true);
    expect(isNewerBuild(at('100'), '100')).toBe(false);
    expect(isNewerBuild(at('50'), '100')).toBe(false);
    expect(isNewerBuild(at('200'), 'dev')).toBe(false);
  });
});
