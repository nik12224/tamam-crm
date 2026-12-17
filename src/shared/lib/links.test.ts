import { describe, expect, it } from 'vitest';
import { instagramHref, linkInfo, safeHref, telegramHref } from './links';

describe('safeHref', () => {
  it('https остаётся https', () => {
    expect(safeHref('https://example.com/a')).toBe('https://example.com/a');
  });
  it('http поднимается до https', () => {
    expect(safeHref('http://example.com')).toBe('https://example.com/');
  });
  it('без схемы добавляет https', () => {
    expect(safeHref('t.me/testuser')).toBe('https://t.me/testuser');
  });
  it('опасные схемы не открываются', () => {
    expect(safeHref('javascript:alert(1)')).toBeNull();
    expect(safeHref('JaVaScRiPt:alert(1)')).toBeNull();
    expect(safeHref('data:text/html,<script>1</script>')).toBeNull();
    expect(safeHref('file:///etc/passwd')).toBeNull();
    expect(safeHref('vbscript:x')).toBeNull();
  });
  it('пустое и мусор дают null', () => {
    expect(safeHref('')).toBeNull();
    expect(safeHref('   ')).toBeNull();
    expect(safeHref('просто слово')).toBeNull();
  });
});

describe('linkInfo', () => {
  it('2ГИС', () => {
    expect(linkInfo('https://2gis.ru/x')).toMatchObject({ kind: '2gis', label: '2ГИС' });
  });
  it('Instagram с ником', () => {
    expect(linkInfo('https://www.instagram.com/test_s4/')).toMatchObject({
      kind: 'instagram',
      label: 'Instagram @test_s4',
    });
  });
  it('Telegram', () => {
    expect(linkInfo('https://t.me/testuser')).toMatchObject({
      kind: 'telegram',
      label: 'Telegram @testuser',
    });
  });
  it('VK, YouTube, TikTok, Авито', () => {
    expect(linkInfo('https://vk.com/club1').kind).toBe('vk');
    expect(linkInfo('https://youtu.be/abc').kind).toBe('youtube');
    expect(linkInfo('https://www.tiktok.com/@a').kind).toBe('tiktok');
    expect(linkInfo('https://www.avito.ru/x').kind).toBe('avito');
  });
  it('карты', () => {
    expect(linkInfo('https://yandex.ru/maps/org/1').kind).toBe('maps');
    expect(linkInfo('https://maps.app.goo.gl/abc').kind).toBe('maps');
  });
  it('остальное считается сайтом', () => {
    expect(linkInfo('https://example.com')).toMatchObject({ kind: 'site', label: 'Сайт' });
  });
  it('опасная ссылка: подпись есть, href нет', () => {
    const i = linkInfo('javascript:alert(1)');
    expect(i.href).toBeNull();
    expect(i.kind).toBe('site');
  });
  it('похожий домен не принимается за настоящий', () => {
    expect(linkInfo('https://evilt.me/x').kind).toBe('site');
    expect(linkInfo('https://t.me.evil.com/x').kind).toBe('site');
  });
});

describe('telegramHref', () => {
  it('берёт первую ссылку на Telegram', () => {
    expect(telegramHref(['https://2gis.ru/x', 'https://t.me/a', 'https://t.me/b'])).toBe(
      'https://t.me/a',
    );
  });
  it('нет Telegram: null', () => {
    expect(telegramHref(['https://2gis.ru/x'])).toBeNull();
    expect(telegramHref([])).toBeNull();
  });
});

describe('instagramHref', () => {
  it('находит ссылку на Instagram среди остальных', () => {
    expect(instagramHref(['https://t.me/a', 'instagram.com/shop'])).toBe(
      'https://instagram.com/shop',
    );
  });
  it('без Instagram даёт null', () => {
    expect(instagramHref(['https://t.me/a'])).toBeNull();
  });
});
