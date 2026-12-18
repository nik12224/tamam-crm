import { describe, expect, it } from 'vitest';
import { guessOs, installCommand } from './install';

describe('команда установки помощника', () => {
  it('для Mac и Linux через curl и node, ключа в команде нет', () => {
    const cmd = installCommand('mac', 'https://crm.example.com');
    expect(cmd).toBe(
      'curl -fsSL "https://crm.example.com/helper/tamam-helper.mjs" -o ~/tamam-helper.mjs && node ~/tamam-helper.mjs https://crm.example.com',
    );
    expect(cmd).not.toContain('thlp_');
  });

  it('для Windows через curl.exe и PowerShell', () => {
    expect(installCommand('windows', 'https://crm.example.com')).toContain('curl.exe -fsSL');
    expect(installCommand('windows', 'https://crm.example.com')).toContain(
      '$HOME\\tamam-helper.mjs',
    );
  });

  it('угадывает систему по браузеру', () => {
    expect(guessOs('Mozilla/5.0 (Windows NT 10.0; Win64; x64)')).toBe('windows');
    expect(guessOs('Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0)')).toBe('mac');
    expect(guessOs('Mozilla/5.0 (X11; Linux x86_64)')).toBe('linux');
  });
});
