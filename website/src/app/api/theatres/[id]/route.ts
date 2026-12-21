import { answer, readBody, requireAdmin } from "@/backend/http";
import { getTheatre, saveTheatre, setTheatreDeleted } from "@/backend/theatres";

type Ctx = { params: Promise<{ id: string }> };

export const GET = (_req: Request, { params }: Ctx) =>
  answer(async () => {
    await requireAdmin();
    return { theatre: await getTheatre((await params).id) };
  });

export const PATCH = (req: Request, { params }: Ctx) =>
  answer(async () => {
    await requireAdmin();
    return { theatre: await saveTheatre((await params).id, await readBody(req)) };
  });

/** Its past shows stay in the reports, and /restore brings it back. */
export const DELETE = (_req: Request, { params }: Ctx) =>
  answer(async () => {
    await requireAdmin();
    await setTheatreDeleted((await params).id, true);
    return { ok: true };
  });
