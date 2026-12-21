import { getCashBook } from "@/backend/cash-book/book";
import { setStartingCash } from "@/backend/cash-book/start";
import { answer, readBody, requireAdmin } from "@/backend/http";
import { adminName } from "@/backend/shows/save";

type Ctx = { params: Promise<{ id: string }> };

// One theatre's cash book, day by day. Query: from, to (YYYY-MM-DD, inclusive).
export const GET = (req: Request, { params }: Ctx) =>
  answer(async () => {
    await requireAdmin();
    const q = new URL(req.url).searchParams;
    return getCashBook((await params).id, { from: q.get("from") || undefined, to: q.get("to") || undefined });
  });

// { startingCash }
export const PUT = (req: Request, { params }: Ctx) =>
  answer(async () => {
    const { name } = await requireAdmin();
    return setStartingCash((await params).id, adminName(name), await readBody(req));
  });
