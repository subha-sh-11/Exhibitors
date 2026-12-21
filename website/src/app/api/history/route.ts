import { clearHistory, enrichMissingLocations, listHistory } from "@/backend/access/login-history";
import { answer, requireAdmin } from "@/backend/http";

// Every sign-in by an admin.

export const GET = () =>
  answer(async () => {
    await requireAdmin();
    const rows = await listHistory();
    await enrichMissingLocations(rows); // best-effort; fills location when possible
    return { history: rows };
  });

export const DELETE = () =>
  answer(async () => {
    await requireAdmin();
    await clearHistory();
    return { ok: true };
  });
