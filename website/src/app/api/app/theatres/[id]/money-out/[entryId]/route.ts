import { phoneUser } from "@/backend/access/phone";
import { phoneCorrectMoneyOut, phoneRemoveMoneyOut } from "@/backend/cash-book/phone";
import { answer, readBody } from "@/backend/http";

type Ctx = { params: Promise<{ id: string; entryId: string }> };

// { date, amount, kind, note }
export const PUT = (req: Request, { params }: Ctx) =>
  answer(async () => {
    const user = await phoneUser(req);
    const { id, entryId } = await params;
    return phoneCorrectMoneyOut(user, id, entryId, await readBody(req));
  });

export const DELETE = (req: Request, { params }: Ctx) =>
  answer(async () => {
    const user = await phoneUser(req);
    const { id, entryId } = await params;
    return phoneRemoveMoneyOut(user, id, entryId);
  });
