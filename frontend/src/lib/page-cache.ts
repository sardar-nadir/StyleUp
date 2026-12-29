/**
 * Screens already opened in this tab, so coming back shows them at once while
 * a fresh copy loads. Held in memory only: a reload, a saved change, signing
 * out or another account all empty it. Only for showing screens; editors load
 * their own data afresh, and the backend checks every request.
 */
const MAX_AGE_MS = 30 * 60_000;
const pages = new Map<string, { at: number; data: unknown }>();
const loading = new Map<string, Promise<unknown>>();
let version = 0;

/** Changes whenever the kept screens are emptied. */
export const pagesVersion = () => version;

export function recallPage<T>(key: string | undefined): T | undefined {
  const page = key === undefined ? undefined : pages.get(key);
  return page && Date.now() - page.at < MAX_AGE_MS
    ? (page.data as T)
    : undefined;
}

/** `asked` is the version when the request began; an outdated answer is dropped. */
export function keepPage(key: string, data: unknown, asked = version) {
  if (asked === version) pages.set(key, { at: Date.now(), data });
}

/**
 * Loads a kept screen. Leaving it midway lets the load finish and be kept, and
 * coming back joins that load instead of starting again.
 */
export function loadPage<T>(key: string, load: () => Promise<T>): Promise<T> {
  const underway = loading.get(key) as Promise<T> | undefined;
  if (underway) return underway;
  const asked = version;
  const started = load()
    .then((data) => {
      keepPage(key, data, asked);
      return data;
    })
    .finally(() => {
      if (loading.get(key) === started) loading.delete(key);
    });
  loading.set(key, started);
  return started;
}

export function forgetPages() {
  pages.clear();
  loading.clear();
  version += 1;
}
