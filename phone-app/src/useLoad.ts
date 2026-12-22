import { useFocusEffect } from "@react-navigation/native";
import { useCallback, useLayoutEffect, useRef, useState } from "react";
import { cached, remember } from "./loadCache";

type Loaded<T> = { key?: string; value: T | null; error: string | null };

/**
 * Load data whenever the screen comes into focus, and again when `key` changes
 * (e.g. switching theatre). Supports pull-to-refresh. When another screen has
 * already loaded the same key, that shows straight away while the fresh copy loads.
 * Leave `key` out when a remembered copy mustn't be shown. refresh loads again without the spinner.
 */
export function useLoad<T>(loader: () => Promise<T>, key?: string) {
  const [loaded, setLoaded] = useState<Loaded<T>>(() => ({ key, value: cached<T>(key), error: null }));
  const [refreshing, setRefreshing] = useState(false);
  const latest = useRef({ loader, key });
  useLayoutEffect(() => {
    latest.current = { loader, key };
  });

  const load = useCallback(async (isRefresh = false) => {
    const { loader: run, key: forKey } = latest.current;
    if (isRefresh) setRefreshing(true);
    // A slow answer for a theatre they've since left doesn't replace the new one.
    const stillHere = () => latest.current.key === forKey;
    try {
      const value = await run();
      remember(forKey, value);
      if (stillHere()) setLoaded({ key: forKey, value, error: null });
    } catch (e) {
      const error = e instanceof Error ? e.message : "Something went wrong.";
      if (stillHere()) setLoaded((was) => ({ key: forKey, value: was.key === forKey ? was.value : cached<T>(forKey), error }));
    } finally {
      setRefreshing(false);
    }
  }, []);

  // The same function every time, so a timer can hold it.
  const refresh = useCallback(() => load(), [load]);

  useFocusEffect(
    useCallback(() => {
      const known = cached<T>(key);
      if (known) setLoaded({ key, value: known, error: null });
      void load();
    }, [load, key]),
  );

  // Another day or theatre: never show the last one's figures under the new name.
  const now: Loaded<T> = loaded.key === key ? loaded : { value: cached<T>(key), error: null };
  return { data: now.value, error: now.error, refreshing, reload: () => load(true), refresh };
}
