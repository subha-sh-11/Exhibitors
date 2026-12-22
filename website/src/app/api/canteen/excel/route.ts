import { canteenExcel } from "@/backend/canteen/excel";
import { canteenReport } from "@/backend/canteen/report";
import { answerWith, requireAdmin } from "@/backend/http";
import { readAsk } from "@/backend/reports/sums";

// The canteen book as an Excel file. Query: as for /api/canteen.
export const GET = (req: Request) =>
  answerWith(async () => {
    await requireAdmin();
    const data = await canteenReport(readAsk(new URL(req.url).searchParams));
    return new Response(await canteenExcel(data), {
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="Canteen ${data.ask.from} to ${data.ask.to}.xlsx"`,
        "Cache-Control": "no-store",
      },
    });
  });
