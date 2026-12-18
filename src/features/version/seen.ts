const KEY = 'tamam-crm-seen-version';
const UPDATE_KEY = 'tamam-crm-update-clicked';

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

/** Человек нажал «Обновить» в плашке: после перезагрузки сразу покажем «Что нового». */
export const markUpdateClicked = (): void => {
  try {
    sessionStorage.setItem(UPDATE_KEY, '1');
  } catch {
    // хранилище закрыто: окно покажется по обычному правилу
  }
};

/** Забирает отметку «нажал Обновить» (один раз). */
export const takeUpdateClicked = (): boolean => {
  try {
    const v = sessionStorage.getItem(UPDATE_KEY) === '1';
    sessionStorage.removeItem(UPDATE_KEY);
    return v;
  } catch {
    return false;
  }
};
