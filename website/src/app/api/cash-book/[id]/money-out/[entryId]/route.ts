import { correctMoneyOut, removeMoneyOut } from "@/backend/cash-book/money-out";
import { answer, readBody, requireAdmin } from "@/backend/http";
import { adminName } from "@/backend/shows/save";

type Ctx = { params: Promise<{ id: string; entryId: string }> };
const admin = async () => ({ managerId: null, name: adminName((await requireAdmin()).name) });

// { date, amount, kind, note }
export const PUT = (req: Request, { params }: Ctx) =>
  answer(async () => {
    const who = await admin();
    const { id, entryId } = await params;
    return correctMoneyOut(id, entryId, who, await readBody(req));
  });

export const DELETE = (_req: Request, { params }: Ctx) =>
  answer(async () => {
    const who = await admin();
    const { id, entryId } = await params;
    return removeMoneyOut(id, entryId, who);
  });
