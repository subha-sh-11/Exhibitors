"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/** Sent after something is saved, so the menu and to-do list catch up at once. */
const CHANGED = "office-changed";
const OFFLINE = "Can't reach the server. Check your connection and try again.";

/** Calls one of our own routes. Throws an Error whose message can be shown as it is. */
/** A FormData body, such as a file, goes as it is. Anything else goes as JSON. */
export async function api<T>(path: string, init?: { method?: string; body?: unknown }): Promise<T> {
  const form = init?.body instanceof FormData;
  const res = await fetch(path, {
    method: init?.method ?? "GET",
    cache: "no-store",
    headers: init?.body === undefined || form ? undefined : { "Content-Type": "application/json" },
    body: init?.body === undefined ? undefined : form ? (init.body as FormData) : JSON.stringify(init.body),
  }).catch(() => {
    throw new Error(OFFLINE);
  });
  if (res.status === 401) {
    window.location.href = "/login";
    throw new Error("Sign in again.");
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || "Something went wrong. Try again.");
  if (init?.method && init.method !== "GET") window.dispatchEvent(new Event(CHANGED));
  return data as T;
}

export const messageOf = (e: unknown) => (e instanceof Error ? e.message : "Something went wrong. Try again.");

/**
 * Loads a route when the page opens and whenever its path changes. A null path loads nothing.
 * With every, it also loads quietly again after that many milliseconds while the page is in view, after anything is saved,
 * and when the tab comes back into view.
 */
export function useApi<T>(path: string | null, every = 0) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(path !== null);
  const latest = useRef(0);

  const load = useCallback(async () => {
    const mine = ++latest.current;
    if (path === null) return setLoading(false);
    setLoading(true);
    try {
      const d = await api<T>(path);
      // A slower, older answer must not replace a newer one.
      if (mine === latest.current) {
        setData(d);
        setError("");
      }
    } catch (e) {
      // What's on screen belongs to another path by now, so don't leave it there to be edited.
      if (mine === latest.current) {
        setData(null);
        setError(messageOf(e));
      }
    } finally {
      if (mine === latest.current) setLoading(false);
    }
  }, [path]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (!every || path === null) return;
    const again = async () => {
      if (document.hidden) return;
      const before = latest.current;
      // If this one fails, what's on screen stays and the next one tries again.
      const d = await api<T>(path).catch(() => null);
      if (d && before === latest.current) {
        setData(d);
        setError("");
      }
    };
    const timer = setInterval(again, every);
    window.addEventListener(CHANGED, again);
    // Coming back to the tab, such as from the phone app in another one, shows what was sent meanwhile.
    document.addEventListener("visibilitychange", again);
    return () => {
      clearInterval(timer);
      window.removeEventListener(CHANGED, again);
      document.removeEventListener("visibilitychange", again);
    };
  }, [path, every]);

  return { data, setData, error, loading, load };
}
