import { api } from '../../shared/api/client';

export interface IMe {
  login: string;
  mustChange: boolean;
}

export const fetchMe = () => api<{ user: IMe }>('/api/me').then((r) => r.user);

export const postChangePassword = (body: { current: string; next: string }) =>
  api<{ ok: true; user: IMe }>('/api/me/password', { method: 'POST', body });

export const postLogoutAll = () => api<{ ok: true }>('/api/me/logout-all', { method: 'POST' });

export const postLogout = () => api<{ ok: true }>('/api/logout', { method: 'POST', body: {} });
