// The last data each screen loaded, by its load key. A screen that opens on data another screen
// has just loaded shows it at once and refreshes it quietly, instead of showing a spinner.
// A key always means the same data, such as "theatre|date" for a day at a theatre.

const cache = new Map<string, unknown>();

export const cached = <T>(key: string | undefined): T | null => (key ? ((cache.get(key) as T | undefined) ?? null) : null);

export function remember(key: string | undefined, data: unknown) {
  if (key) cache.set(key, data);
}

/** After anything is saved, or a different rep signs in, nothing old is shown. */
export function clearLoadCache() {
  cache.clear();
}
