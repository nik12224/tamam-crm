/** Команды установки помощника: одна строка в терминале, дальше помощник сам сделает ярлык на рабочем столе. */
export type TOs = 'mac' | 'windows' | 'linux';

export const OS_LIST: { id: TOs; title: string; where: string }[] = [
  { id: 'mac', title: 'Mac', where: 'Откройте программу «Терминал» (Finder, Программы, Утилиты).' },
  {
    id: 'windows',
    title: 'Windows',
    where: 'Откройте PowerShell: правой кнопкой по «Пуску», «Терминал» или «Windows PowerShell».',
  },
  { id: 'linux', title: 'Linux', where: 'Откройте терминал.' },
];

export const helperUrl = (origin: string): string => `${origin}/helper/tamam-helper.mjs`;

/** Скачать помощника и запустить с адресом CRM. Ключ помощник спросит сам, в команде его нет. */
export function installCommand(os: TOs, origin: string): string {
  const url = helperUrl(origin);
  if (os === 'windows')
    return `curl.exe -fsSL "${url}" -o "$HOME\\tamam-helper.mjs"; node "$HOME\\tamam-helper.mjs" ${origin}`;
  return `curl -fsSL "${url}" -o ~/tamam-helper.mjs && node ~/tamam-helper.mjs ${origin}`;
}

/** Угадываем систему по браузеру, чтобы сразу открыть нужную вкладку. */
export function guessOs(ua = navigator.userAgent): TOs {
  if (/Windows/i.test(ua)) return 'windows';
  if (/Mac/i.test(ua)) return 'mac';
  return 'linux';
}
