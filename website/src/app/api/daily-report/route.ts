import { dailyList } from "@/backend/daily-report/rows";
import { answer, requireAdmin } from "@/backend/http";

// The days there's a daily report for. Query: from, to (YYYY-MM-DD, inclusive), region.
export const GET = (req: Request) =>
  answer(async () => {
    await requireAdmin();
    const q = new URL(req.url).searchParams;
    return dailyList(q.get("from"), q.get("to"), q.get("region"));
  });
