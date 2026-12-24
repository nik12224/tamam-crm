import { api } from '../../shared/api/client';

export interface IMe {
  login: string;
  mustChange: boolean;
  /** Владелец CRM: видит «Приглашения» в Настройках. Приходит только из /api/me. */
  owner?: boolean;
  /** Когда создан код восстановления пароля, мс. 0 или нет поля: кода нет. Приходит только из /api/me. */
  recovery?: number;
}

export const fetchMe = () => api<{ user: IMe }>('/api/me').then((r) => r.user);

export const postChangePassword = (body: { current: string; next: string }) =>
  api<{ ok: true; user: IMe }>('/api/me/password', { method: 'POST', body });

export const postLogoutAll = () => api<{ ok: true }>('/api/me/logout-all', { method: 'POST' });

export const postLogout = () => api<{ ok: true }>('/api/logout', { method: 'POST', body: {} });

/** Новый код восстановления пароля: старый перестаёт работать, новый виден один раз. */
export const postRecoveryCode = (body: { current: string }) =>
  api<{ code: string; created: number }>('/api/me/recovery', { method: 'POST', body });
