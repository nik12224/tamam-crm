const KEY = 'tamam-crm-seen-version';

/** Какую версию человек уже видел на этом устройстве. */
export const getSeenVersion = (): string | null => {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null;
  }
};

export const setSeenVersion = (v: string): void => {
  try {
    localStorage.setItem(KEY, v);
  } catch {
    // хранилище закрыто (приватный режим): окно просто покажется снова
  }
};
