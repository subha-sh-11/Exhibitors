import { editCanteenItem, removeCanteenItem } from "@/backend/canteen/change";
import { answer, readBody, requireAdmin } from "@/backend/http";

type Ctx = { params: Promise<{ itemId: string }> };

// { theatreId, name, unit, price, kind, madeFrom, makes }
export const PUT = (req: Request, { params }: Ctx) =>
  answer(async () => {
    await requireAdmin();
    const body = await readBody(req);
    return editCanteenItem(String(body.theatreId ?? ""), (await params).itemId, body);
  });

// { theatreId }
export const DELETE = (req: Request, { params }: Ctx) =>
  answer(async () => {
    await requireAdmin();
    const body = await readBody(req);
    return removeCanteenItem(String(body.theatreId ?? ""), (await params).itemId);
  });
