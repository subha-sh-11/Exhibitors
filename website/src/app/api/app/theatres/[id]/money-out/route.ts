import { phoneUser } from "@/backend/access/phone";
import { phoneAddMoneyOut } from "@/backend/cash-book/phone";
import { answer, readBody } from "@/backend/http";

// { date, amount, kind, note }
export const POST = (req: Request, { params }: { params: Promise<{ id: string }> }) =>
  answer(async () => phoneAddMoneyOut(await phoneUser(req), (await params).id, await readBody(req)));
