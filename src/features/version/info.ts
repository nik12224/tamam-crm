import changelog from '../../../CHANGELOG.md?raw';
import { parseChangelog } from './changelog';

/** Версия и номер сборки подставляет Vite. В тестах и dev без подстановки остаётся запасное значение. */
export const APP_VERSION: string = typeof __APP_VERSION__ === 'string' ? __APP_VERSION__ : '0.0.0';
export const BUILD_ID: string = typeof __BUILD_ID__ === 'string' ? __BUILD_ID__ : 'dev';
export const BUILD_TIME: number = typeof __BUILD_TIME__ === 'number' ? __BUILD_TIME__ : 0;
export const RELEASES = parseChangelog(changelog);
/** В `npm run dev:web` нет version.json: плашку обновления не включаем. */
export const CAN_CHECK_UPDATES = import.meta.env.PROD && BUILD_ID !== 'dev';
