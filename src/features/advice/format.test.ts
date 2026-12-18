import { describe, expect, it } from 'vitest';
import { parseAdvice } from './format';

describe('разбор ответа совета', () => {
  it('находит заголовки, пункты и обычные строки', () => {
    expect(
      parseAdvice('Ситуация:\n- Клиент молчит\n\nЧто делать дальше: написать\nПросто текст'),
    ).toEqual([
      { kind: 'head', text: 'Ситуация', rest: '' },
      { kind: 'item', text: 'Клиент молчит' },
      { kind: 'head', text: 'Что делать дальше', rest: 'написать' },
      { kind: 'text', text: 'Просто текст' },
    ]);
  });
});
