import { answer, readBody, requireAdmin } from "@/backend/http";
import { deleteManager, saveManager } from "@/backend/managers";

type Ctx = { params: Promise<{ id: string }> };

export const PATCH = (req: Request, { params }: Ctx) =>
  answer(async () => {
    await requireAdmin();
    return { manager: await saveManager((await params).id, await readBody(req)) };
  });

export const DELETE = (_req: Request, { params }: Ctx) =>
  answer(async () => {
    await requireAdmin();
    await deleteManager((await params).id);
    return { ok: true };
  });
