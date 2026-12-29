import { answerWith, requireAdmin } from "@/backend/http";
import { settlementExcel, settlementLines } from "@/backend/sharing/settlement-excel";

type Ctx = { params: Promise<{ id: string }> };

// What each distributor is owed for a movie, as an Excel file. Query: from and to, both optional.
export const GET = (req: Request, { params }: Ctx) =>
  answerWith(async () => {
    await requireAdmin();
    const q = new URL(req.url).searchParams;
    const data = await settlementLines((await params).id, q.get("from"), q.get("to"));
    return new Response(await settlementExcel(data), {
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="Settlement.xlsx"`,
        "Cache-Control": "no-store",
      },
    });
  });
