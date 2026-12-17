import { describe, expect, it } from 'vitest';
import { aiFoundOf, sourceUrl } from './aiFound';

describe('метка «найден нейросетью»', () => {
  it('читает метку и терпит мусор', () => {
    expect(aiFoundOf({ extra: {} })).toBeNull();
    expect(aiFoundOf({ extra: { aiFound: 'да' } })).toBeNull();
    expect(
      aiFoundOf({ extra: { aiFound: { source: 'https://2gis.ru/x', at: 5, by: 'Claude' } } }),
    ).toEqual({
      source: 'https://2gis.ru/x',
      at: 5,
      by: 'Claude',
    });
    expect(aiFoundOf({ extra: { aiFound: { source: 7 } } })).toEqual({ source: '', at: 0, by: '' });
  });
  it('источник открывается только по http и https', () => {
    expect(sourceUrl('https://2gis.ru/x')).toBe('https://2gis.ru/x');
    expect(sourceUrl('javascript:alert(1)')).toBeNull();
    expect(sourceUrl('2ГИС, Баку')).toBeNull();
  });
});
