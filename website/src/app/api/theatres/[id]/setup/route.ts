import { answer, readBody, requireAdmin } from "@/backend/http";
import { getSetup, getTheatre, saveSetup } from "@/backend/theatres";

type Ctx = { params: Promise<{ id: string }> };

// A theatre's usual ticket prices, and its show timings.
export const GET = (_req: Request, { params }: Ctx) =>
  answer(async () => {
    await requireAdmin();
    const { id } = await params;
    await getTheatre(id);
    return getSetup(id);
  });

export const PUT = (req: Request, { params }: Ctx) =>
  answer(async () => {
    const { email: by } = await requireAdmin();
    return saveSetup((await params).id, await readBody(req), by);
  });
