import { describe, expect, it } from 'vitest';
import { noteParts } from './noteText';

describe('ссылки в заметке', () => {
  it('находит адреса, знаки препинания оставляет тексту', () => {
    const text = 'Пример: https://example.com/menu, ещё (http://a.ru/x?y=1).\nПисать после 14:00';
    expect(noteParts(text).filter((p) => p.href)).toEqual([
      { text: 'https://example.com/menu', href: 'https://example.com/menu' },
      { text: 'http://a.ru/x?y=1', href: 'http://a.ru/x?y=1' },
    ]);
    expect(
      noteParts(text)
        .map((p) => p.text)
        .join(''),
    ).toBe(text);
  });

  it('обычный текст и опасные адреса ссылкой не становятся', () => {
    for (const text of ['Решили без логотипа', 'javascript:alert(1)', 'data:text/html,x'])
      expect(noteParts(text)).toEqual([{ text }]);
    expect(noteParts('')).toEqual([]);
  });
});
