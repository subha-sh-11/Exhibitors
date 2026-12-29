import { phoneUser } from "@/backend/access/phone";
import { phoneEditCanteenItem, phoneRemoveCanteenItem } from "@/backend/canteen/phone";
import { answer, readBody } from "@/backend/http";

type Ctx = { params: Promise<{ id: string; itemId: string }> };

// { name, unit, price, kind, madeFrom, makes }
export const PUT = (req: Request, { params }: Ctx) =>
  answer(async () => {
    const { id, itemId } = await params;
    return phoneEditCanteenItem(await phoneUser(req), id, itemId, await readBody(req));
  });

export const DELETE = (req: Request, { params }: Ctx) =>
  answer(async () => {
    const { id, itemId } = await params;
    return phoneRemoveCanteenItem(await phoneUser(req), id, itemId);
  });
