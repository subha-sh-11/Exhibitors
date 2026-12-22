import { canteenReport } from "@/backend/canteen/report";
import { answer, requireAdmin } from "@/backend/http";
import { readAsk } from "@/backend/reports/sums";

// Every theatre's canteen book between two days. Query: from, to (YYYY-MM-DD), state, region, theatreId.
// Each item's days and the purchases come only for one theatre; the Excel file has them all.
export const GET = (req: Request) =>
  answer(async () => {
    await requireAdmin();
    const report = await canteenReport(readAsk(new URL(req.url).searchParams));
    return report.ask.theatreId ? report : { ...report, days: [], purchases: [] };
  });
