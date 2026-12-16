import { saveCollections } from "@/backend/bookings";
import { answer, readBody, requireRight } from "@/backend/http";

type Ctx = { params: Promise<{ id: string }> };

export const PUT = (req: Request, { params }: Ctx) =>
  answer(async () => {
    const by = await requireRight("money");
    return saveCollections((await params).id, await readBody(req), by);
  });
