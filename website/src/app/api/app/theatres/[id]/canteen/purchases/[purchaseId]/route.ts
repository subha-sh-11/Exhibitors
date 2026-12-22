import { phoneUser } from "@/backend/access/phone";
import { phoneEditPurchase, phoneRemovePurchase } from "@/backend/canteen/phone";
import { answer, readBody } from "@/backend/http";

type Ctx = { params: Promise<{ id: string; purchaseId: string }> };

// As for adding one.
export const PUT = (req: Request, { params }: Ctx) =>
  answer(async () => {
    const { id, purchaseId } = await params;
    return phoneEditPurchase(await phoneUser(req), id, purchaseId, await readBody(req));
  });

export const DELETE = (req: Request, { params }: Ctx) =>
  answer(async () => {
    const { id, purchaseId } = await params;
    return phoneRemovePurchase(await phoneUser(req), id, purchaseId);
  });
