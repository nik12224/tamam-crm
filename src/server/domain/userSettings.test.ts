import { describe, expect, it } from 'vitest';
import {
  DEFAULT_PROFILE,
  DEFAULT_SETTINGS,
  normalizeProfile,
  normalizeSettings,
} from './userSettings';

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

describe('звук уведомлений', () => {
  it('по умолчанию включён, мусор заменяется значением по умолчанию', () => {
    expect(normalizeSettings({}).sound).toBe(true);
    expect(normalizeSettings({ sound: 'нет' }).sound).toBe(true);
    expect(normalizeSettings({ sound: false }).sound).toBe(false);
    expect(normalizeSettings({}).soundKind).toBe('epiano');
    expect(normalizeSettings({ soundKind: 'drop' }).soundKind).toBe('drop');
    expect(normalizeSettings({ soundKind: 'soft' }).soundKind).toBe('epiano');
  });
});

describe('норма касаний', () => {
  it('по умолчанию 20, свою принимаем от 1 до 200, мусор заменяем', () => {
    expect(normalizeSettings({}).touchGoal).toBe(20);
    expect(normalizeSettings({ touchGoal: 40 }).touchGoal).toBe(40);
    expect(normalizeSettings({ touchGoal: 0 }).touchGoal).toBe(20);
    expect(normalizeSettings({ touchGoal: 201 }).touchGoal).toBe(20);
    expect(normalizeSettings({ touchGoal: 12.5 }).touchGoal).toBe(20);
    expect(normalizeSettings({ touchGoal: '30' }).touchGoal).toBe(20);
  });
});

describe('профиль из мастера', () => {
  it('по умолчанию пустой, мастер не пройден', () => {
    expect(normalizeSettings({}).profile).toEqual(DEFAULT_PROFILE);
    expect(DEFAULT_PROFILE.onboarding).toBe('new');
  });
  it('верные поля сохраняются, мусор заменяется', () => {
    const p = normalizeProfile({
      niche: 'beauty',
      about: '  Делаю сайты  ',
      skill: 1,
      sales: 2,
      channels: ['telegram', 'whatsapp', 'fax', 'telegram'],
      onboarding: 'done',
      tour: true,
    });
    expect(p).toEqual({
      niche: 'beauty',
      about: 'Делаю сайты',
      skill: 1,
      sales: 2,
      channels: ['whatsapp', 'telegram'],
      onboarding: 'done',
      tour: true,
    });
    expect(
      normalizeProfile({ niche: 'x', skill: 3, sales: 'a', onboarding: 'y', tour: 'да' }),
    ).toEqual(DEFAULT_PROFILE);
  });
  it('описание обрезается до лимита', () => {
    expect(normalizeProfile({ about: 'я'.repeat(900) }).about).toHaveLength(500);
  });
});
