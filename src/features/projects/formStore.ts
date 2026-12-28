import { useSyncExternalStore } from 'react';

/**
 * Окно «Новый проект» одно на всю CRM: его открывают экран проектов, карточка лида
 * и сама CRM, когда лид перешёл в «Ждём оплату» (тогда ask: спрашиваем, а не создаём молча).
 */
export interface IProjectFormState {
  leadId: string | null;
  ask: boolean;
}
let state: IProjectFormState | null = null;
const subs = new Set<() => void>();
const set = (next: IProjectFormState | null) => {
  state = next;
  subs.forEach((f) => f());
};

export const openProjectForm = (leadId: string | null = null) => set({ leadId, ask: false });
/** Лид оплатил: предложить проект. Если проект у него уже есть, окно само не покажется. */
export const askForProject = (leadId: string) => set({ leadId, ask: true });
export const closeProjectForm = () => set(null);

export const useProjectForm = () =>
  useSyncExternalStore(
    (f) => {
      subs.add(f);
      return () => {
        subs.delete(f);
      };
    },
    () => state,
    () => state,
  );
