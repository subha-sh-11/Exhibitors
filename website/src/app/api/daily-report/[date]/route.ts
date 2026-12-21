import { dailyExcel } from "@/backend/daily-report/excel";
import { dailyRows } from "@/backend/daily-report/rows";
import { answerWith, requireAdmin } from "@/backend/http";

// One day's report as an Excel file, made from what's entered at that moment. Query: region, for only its theatres.
export const GET = (req: Request, { params }: { params: Promise<{ date: string }> }) =>
  answerWith(async () => {
    await requireAdmin();
    const { date } = await params;
    const region = new URL(req.url).searchParams.get("region");
    const file = await dailyExcel(await dailyRows(date, region));
    return new Response(file, {
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="Daily report ${date}${region ? ` ${region}` : ""}.xlsx"`,
        "Cache-Control": "no-store",
      },
    });
  });
