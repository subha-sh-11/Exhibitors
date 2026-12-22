import { phoneUser } from "@/backend/access/phone";
import { phoneAddPurchase } from "@/backend/canteen/phone";
import { answer, readBody } from "@/backend/http";

// { date, itemId or newItem: { name, unit, price }, qty, amount, note }
export const POST = (req: Request, { params }: { params: Promise<{ id: string }> }) =>
  answer(async () => phoneAddPurchase(await phoneUser(req), (await params).id, await readBody(req)));
