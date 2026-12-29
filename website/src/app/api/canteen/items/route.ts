import { addCanteenItem } from "@/backend/canteen/change";
import { answer, readBody, requireAdmin } from "@/backend/http";

// A new canteen item: { theatreId, name, unit, price, kind, madeFrom, makes }
export const POST = (req: Request) =>
  answer(async () => {
    await requireAdmin();
    const body = await readBody(req);
    return addCanteenItem(String(body.theatreId ?? ""), body);
  });
