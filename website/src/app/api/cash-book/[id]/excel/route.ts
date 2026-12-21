import { getCashBook } from "@/backend/cash-book/book";
import { cashBookExcel } from "@/backend/cash-book/excel";
import { answerWith, requireAdmin } from "@/backend/http";

// One theatre's cash book as an Excel file. Query: from, to (YYYY-MM-DD, inclusive).
export const GET = (req: Request, { params }: { params: Promise<{ id: string }> }) =>
  answerWith(async () => {
    await requireAdmin();
    const q = new URL(req.url).searchParams;
    const book = await getCashBook((await params).id, { from: q.get("from") || undefined, to: q.get("to") || undefined });
    return new Response(await cashBookExcel(book), {
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="Cash book ${book.from} to ${book.to}.xlsx"`,
        "Cache-Control": "no-store",
      },
    });
  });
