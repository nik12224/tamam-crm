/** Что лежит на сервере: version.json кладёт Vite при каждой сборке. */
export interface ILatest {
  version: string;
  build: string;
  builtAt: number;
}

/** Спрашивает у сервера, какая сборка сейчас выложена. Сеть или ответ не тот: null, молча. */
export async function fetchLatest(): Promise<ILatest | null> {
  try {
    const res = await fetch('/app/version.json', {
      cache: 'no-store',
      credentials: 'same-origin',
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) return null;
    const v = (await res.json()) as Partial<ILatest>;
    if (typeof v.version !== 'string' || typeof v.build !== 'string') return null;
    return { version: v.version, build: v.build, builtAt: Number(v.builtAt) || 0 };
  } catch {
    return null;
  }
}

/** Выложена ли сборка новее открытой. Сравниваем время: старый ответ из кеша не считается новым. */
export const isNewerBuild = (latest: ILatest, openBuild: string): boolean => {
  const mine = Number(openBuild);
  return Number.isFinite(mine) && Number(latest.build) > mine;
};
