import { answer, readBody, requireAdmin } from "@/lib/exhibitor/http";
import { deleteRep, saveRep } from "@/lib/exhibitor/reps";

type Ctx = { params: Promise<{ id: string }> };

export const PATCH = (req: Request, { params }: Ctx) =>
  answer(async () => {
    await requireAdmin();
    return { rep: await saveRep((await params).id, await readBody(req)) };
  });

export const DELETE = (_req: Request, { params }: Ctx) =>
  answer(async () => {
    await requireAdmin();
    await deleteRep((await params).id);
    return { ok: true };
  });
