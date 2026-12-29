import { phoneUser } from "@/backend/access/phone";
import { phoneAddCanteenItem } from "@/backend/canteen/phone";
import { answer, readBody } from "@/backend/http";

// A new canteen item: { name, unit, price, kind, madeFrom, makes }
export const POST = (req: Request, { params }: { params: Promise<{ id: string }> }) =>
  answer(async () => phoneAddCanteenItem(await phoneUser(req), (await params).id, await readBody(req)));
