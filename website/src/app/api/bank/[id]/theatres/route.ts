import { setTheatres } from "@/backend/bank";
import { answer, readBody, requireRight } from "@/backend/http";

type Ctx = { params: Promise<{ id: string }> };

// Body: theatreIds, from.
export const PUT = (req: Request, { params }: Ctx) =>
  answer(async () => {
    const by = await requireRight("money");
    await setTheatres((await params).id, await readBody(req), by);
    return { ok: true };
  });
