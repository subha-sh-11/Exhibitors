import * as Updates from "expo-updates";
import { useEffect } from "react";
import { AppState } from "react-native";

// Back after this long, the rep is starting afresh, so an update can restart the app.
const AWAY_LONG_MS = 30 * 60_000;

/**
 * Picks up a newly published version of the app on its own, with no reinstall. When the app
 * opens, it downloads any update and restarts into it. When it comes back to the screen it
 * restarts only after a long time away: a short trip, such as to answer a call,
 * mustn't lose what the rep was entering. Then the update is kept for the next time it opens.
 */
export function useAppUpdates() {
  useEffect(() => {
    // Updates only exist in installed builds, not in development or the web version.
    if (__DEV__ || !Updates.isEnabled) return;
    let busy = false;
    let leftAt = 0;
    const check = async (restart: boolean) => {
      if (busy) return;
      busy = true;
      try {
        const { isAvailable } = await Updates.checkForUpdateAsync();
        if (isAvailable) {
          await Updates.fetchUpdateAsync();
          if (restart) await Updates.reloadAsync();
        }
      } catch {
        // No connection or the update server is down: keep running the current version.
      } finally {
        busy = false;
      }
    };
    void check(true);
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "background") leftAt = Date.now();
      if (state === "active") void check(leftAt > 0 && Date.now() - leftAt > AWAY_LONG_MS);
    });
    return () => sub.remove();
  }, []);
}
