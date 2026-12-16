import { answer, readBody, requireAdmin } from "@/lib/exhibitor/http";
import { getSetup, getTheatre, saveSetup } from "@/lib/exhibitor/theatres";

type Ctx = { params: Promise<{ id: string }> };

// A theatre's usual canteen, parking and other prices, and its show timings.
export const GET = (_req: Request, { params }: Ctx) =>
  answer(async () => {
    await requireAdmin();
    const { id } = await params;
    await getTheatre(id);
    return getSetup(id);
  });

export const PUT = (req: Request, { params }: Ctx) =>
  answer(async () => {
    const by = await requireAdmin();
    return saveSetup((await params).id, await readBody(req), by);
  });
