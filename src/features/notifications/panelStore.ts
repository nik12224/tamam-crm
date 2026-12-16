/** Открыт ли список уведомлений. Общий, чтобы его мог открыть и колокольчик, и «Показать все» во всплывающем окне. */
let isOpen = false;
const subs = new Set<() => void>();

export const subscribePanel = (f: () => void) => {
  subs.add(f);
  return () => {
    subs.delete(f);
  };
};
export const getPanelOpen = () => isOpen;
export function setPanelOpen(v: boolean) {
  if (isOpen === v) return;
  isOpen = v;
  subs.forEach((f) => f());
}
