import { clearHistory, enrichMissingLocations, listHistory } from "@/backend/access/login-history";
import { answer, requireRight } from "@/backend/http";

// Every sign-in to the website. Admins only.

export const GET = () =>
  answer(async () => {
    await requireRight("team");
    const rows = await listHistory();
    await enrichMissingLocations(rows); // best-effort; fills location when possible
    return { history: rows };
  });

export const DELETE = () =>
  answer(async () => {
    await requireRight("team");
    await clearHistory();
    return { ok: true };
  });
