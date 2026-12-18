import { answer, readBody, requireRight } from "@/backend/http";
import { deleteRep, saveRep } from "@/backend/reps";

type Ctx = { params: Promise<{ id: string }> };

export const PATCH = (req: Request, { params }: Ctx) =>
  answer(async () => {
    await requireRight("run");
    return { rep: await saveRep((await params).id, await readBody(req)) };
  });

export const DELETE = (_req: Request, { params }: Ctx) =>
  answer(async () => {
    await requireRight("run");
    await deleteRep((await params).id);
    return { ok: true };
  });
