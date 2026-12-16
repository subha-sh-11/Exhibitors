import { answer, readBody, requireRight } from "@/backend/http";
import { getSetup, getTheatre, saveSetup } from "@/backend/theatres";

type Ctx = { params: Promise<{ id: string }> };

// A theatre's usual canteen, parking and other prices, and its show timings.
export const GET = (_req: Request, { params }: Ctx) =>
  answer(async () => {
    await requireRight("run");
    const { id } = await params;
    await getTheatre(id);
    return getSetup(id);
  });

export const PUT = (req: Request, { params }: Ctx) =>
  answer(async () => {
    const by = await requireRight("run");
    return saveSetup((await params).id, await readBody(req), by);
  });
