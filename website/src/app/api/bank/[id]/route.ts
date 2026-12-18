import { deleteAccount, getStatement, saveAccount } from "@/backend/bank";
import { answer, readBody, requireRight } from "@/backend/http";

type Ctx = { params: Promise<{ id: string }> };

// The account's statement. Query: from, to. With neither, this month so far.
export const GET = (req: Request, { params }: Ctx) =>
  answer(async () => {
    await requireRight("money");
    const q = new URL(req.url).searchParams;
    return getStatement((await params).id, { from: q.get("from") || undefined, to: q.get("to") || undefined });
  });

export const PATCH = (req: Request, { params }: Ctx) =>
  answer(async () => {
    const by = await requireRight("money");
    return { account: await saveAccount((await params).id, await readBody(req), by) };
  });

export const DELETE = (_req: Request, { params }: Ctx) =>
  answer(async () => {
    await requireRight("money");
    await deleteAccount((await params).id);
    return { ok: true };
  });
