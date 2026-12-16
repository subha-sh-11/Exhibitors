"use client";

import { useCallback, useEffect, useRef, useState } from "react";

const OFFLINE = "Can't reach the server. Check your connection and try again.";

/** Calls one of our own routes. Throws an Error whose message can be shown as it is. */
export async function api<T>(path: string, init?: { method?: string; body?: unknown }): Promise<T> {
  const res = await fetch(path, {
    method: init?.method ?? "GET",
    cache: "no-store",
    headers: init?.body === undefined ? undefined : { "Content-Type": "application/json" },
    body: init?.body === undefined ? undefined : JSON.stringify(init.body),
  }).catch(() => {
    throw new Error(OFFLINE);
  });
  if (res.status === 401) {
    window.location.href = "/login";
    throw new Error("Sign in again.");
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || "Something went wrong. Try again.");
  return data as T;
}

export const messageOf = (e: unknown) => (e instanceof Error ? e.message : "Something went wrong. Try again.");

/** Loads a route when the page opens and whenever its path changes. A null path loads nothing. */
export function useApi<T>(path: string | null) {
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

  return { data, setData, error, loading, load };
}
