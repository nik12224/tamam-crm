import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS, normalizeSettings } from './userSettings';

describe('normalizeSettings', () => {
  it('пустое и мусор дают значения по умолчанию', () => {
    expect(normalizeSettings(undefined)).toEqual(DEFAULT_SETTINGS);
    expect(normalizeSettings('x')).toEqual(DEFAULT_SETTINGS);
    expect(normalizeSettings({ digestTime: '25:99', notify: 'yes', assistantName: '  ' })).toEqual(
      DEFAULT_SETTINGS,
    );
  });
  it('логотип: png принимается, svg и мусор нет', () => {
    const png = 'data:image/png;base64,iVBORw0KGgo=';
    expect(normalizeSettings({ brandLogo: png }).brandLogo).toBe(png);
    expect(normalizeSettings({ brandLogo: 'data:image/svg+xml;base64,PHN2Zz4=' }).brandLogo).toBe(
      '',
    );
    expect(normalizeSettings({ brandLogo: 'https://x.test/a.png' }).brandLogo).toBe('');
    expect(normalizeSettings({ brandName: '  Моя студия ' }).brandName).toBe('Моя студия');
  });
  it('верные поля сохраняются, имя обрезается', () => {
    const s = normalizeSettings({
      assistantName: ' Ася ' + 'я'.repeat(40),
      notify: false,
      digestTime: '08:30',
      reminders: false,
    });
    expect(s.assistantName.startsWith('Ася')).toBe(true);
    expect(s.assistantName.length).toBeLessThanOrEqual(24);
    expect(s).toMatchObject({ notify: false, digestTime: '08:30', reminders: false });
  });
});
