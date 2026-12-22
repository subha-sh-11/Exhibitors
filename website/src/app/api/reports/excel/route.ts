import { answerWith, requireAdmin } from "@/backend/http";
import { reportExcel } from "@/backend/reports/excel";
import { everyView, readAsk, readView } from "@/backend/reports/sums";

// The report as an Excel file, with a sheet for each view. Query: as for /api/reports.
export const GET = (req: Request) =>
  answerWith(async () => {
    await requireAdmin();
    const q = new URL(req.url).searchParams;
    const data = await everyView(readAsk(q));
    return new Response(await reportExcel(data, readView(q.get("by"))), {
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="Report ${data.ask.from} to ${data.ask.to}.xlsx"`,
        "Cache-Control": "no-store",
      },
    });
  });
