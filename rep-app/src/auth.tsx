import * as SecureStore from "expo-secure-store";
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { Platform } from "react-native";
import { api, ApiError, setAuthToken, setUnauthorizedHandler, type Me } from "./api";

const TOKEN_KEY = "cineExhibitors.repToken";

// SecureStore is native-only; the web preview falls back to localStorage.
const storage = {
  get: async () =>
    Platform.OS === "web" ? globalThis.localStorage?.getItem(TOKEN_KEY) ?? null : SecureStore.getItemAsync(TOKEN_KEY),
  set: async (v: string) =>
    Platform.OS === "web" ? globalThis.localStorage?.setItem(TOKEN_KEY, v) : SecureStore.setItemAsync(TOKEN_KEY, v),
  clear: async () =>
    Platform.OS === "web" ? globalThis.localStorage?.removeItem(TOKEN_KEY) : SecureStore.deleteItemAsync(TOKEN_KEY),
};

type AuthState = {
  me: Me | null;
  restoring: boolean;
  /** Set when the saved sign-in couldn't be checked, such as with no signal. It's kept for `restore`. */
  restoreError: string | null;
  /** Checks the saved sign-in again. */
  restore: () => Promise<void>;
  /** The theatre the rep is reporting for (reps can cover more than one). */
  theatreId: string | null;
  setTheatreId: (id: string) => void;
  /** Step 1: sends a code to the phone. In development the code comes back here too. */
  requestCode: (phone: string) => Promise<string | undefined>;
  /** Step 2: checks the code and signs in. */
  verifyCode: (phone: string, code: string) => Promise<void>;
  /** Or signs in with a username and password from the office. */
  signIn: (username: string, password: string) => Promise<void>;
  /** Reloads the rep, their theatres and today's date. */
  refresh: () => Promise<void>;
  signOut: () => Promise<void>;
};

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [me, setMe] = useState<Me | null>(null);
  const [restoring, setRestoring] = useState(true);
  const [restoreError, setRestoreError] = useState<string | null>(null);
  const [theatreId, setTheatreId] = useState<string | null>(null);

  const start = useCallback((next: Me) => {
    setMe(next);
    // Keep the chosen theatre if it's still assigned; otherwise use the first.
    setTheatreId((current) =>
      current && next.theatres.some((t) => t.id === current) ? current : (next.theatres[0]?.id ?? null),
    );
  }, []);

  const forget = useCallback(async () => {
    setAuthToken(null);
    setMe(null);
    setTheatreId(null);
    await storage.clear();
  }, []);

  const signOut = useCallback(async () => {
    await api.signOut().catch(() => undefined);
    await forget();
  }, [forget]);

  // Restore the saved session on launch, so a refresh keeps the rep signed in.
  const check = useCallback(async () => {
    try {
      const token = await storage.get();
      if (token) {
        setAuthToken(token);
        start(await api.me());
      }
    } catch (e) {
      // No signal, or the server is down or restarting: keep the sign-in and let the rep try
      // again. Signing out here would make them ask for a new code. Anything else, such as a
      // refused sign-in or a saved one that can't be read, signs out.
      const passing = e instanceof ApiError && (e.status === 0 || e.status >= 500);
      if (passing) setRestoreError(e.message);
      else await forget();
    } finally {
      setRestoring(false);
    }
  }, [forget, start]);

  const restore = useCallback(async () => {
    setRestoring(true);
    setRestoreError(null);
    await check();
  }, [check]);

  useEffect(() => {
    setUnauthorizedHandler(() => void forget());
    // eslint-disable-next-line react-hooks/set-state-in-effect -- it only sets state after reading the saved sign-in
    void check();
  }, [forget, check]);

  const requestCode = useCallback(async (phone: string) => (await api.requestCode(phone)).devCode, []);

  const enter = useCallback(
    async (token: string) => {
      setAuthToken(token);
      await storage.set(token);
      start(await api.me());
    },
    [start],
  );
  const verifyCode = useCallback(async (phone: string, code: string) => enter((await api.verifyCode(phone, code)).token), [enter]);
  const signIn = useCallback(async (username: string, password: string) => enter((await api.signIn(username, password)).token), [enter]);

  const refresh = useCallback(async () => start(await api.me()), [start]);

  const value = useMemo(
    () => ({ me, restoring, restoreError, restore, theatreId, setTheatreId, requestCode, verifyCode, signIn, refresh, signOut }),
    [me, restoring, restoreError, restore, theatreId, requestCode, verifyCode, signIn, refresh, signOut],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}
