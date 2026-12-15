import { describe, expect, it } from 'vitest';
import { siteCreateSchema, sitePatchSchema } from './site';

describe('адрес сайта', () => {
  it('принимает пустой адрес и https', () => {
    expect(siteCreateSchema.safeParse({ title: 'Демо', url: '' }).success).toBe(true);
    expect(
      siteCreateSchema.safeParse({ title: 'Демо', url: 'https://a.example.com' }).success,
    ).toBe(true);
  });
  it('отклоняет javascript: и data:', () => {
    expect(sitePatchSchema.safeParse({ url: 'javascript:alert(1)' }).success).toBe(false);
    expect(sitePatchSchema.safeParse({ url: 'data:text/html,x' }).success).toBe(false);
  });
  it('название при создании обязательно', () => {
    expect(siteCreateSchema.safeParse({ title: '  ' }).success).toBe(false);
  });
});
