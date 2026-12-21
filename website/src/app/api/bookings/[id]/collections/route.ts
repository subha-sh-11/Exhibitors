import { saveCollections } from "@/backend/bookings";
import { answer, readBody, requireAdmin } from "@/backend/http";

type Ctx = { params: Promise<{ id: string }> };

export const PUT = (req: Request, { params }: Ctx) =>
  answer(async () => {
    const { email: by } = await requireAdmin();
    return saveCollections((await params).id, await readBody(req), by);
  });
