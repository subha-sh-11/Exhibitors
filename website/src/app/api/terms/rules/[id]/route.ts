import { answer, readBody, requireAdmin } from "@/backend/http";
import { deleteRule, saveRule } from "@/backend/sharing/store";

type Ctx = { params: Promise<{ id: string }> };

/** Changes a rule. Sending only endsOn stops it after that day. */
export const PATCH = (req: Request, { params }: Ctx) =>
  answer(async () => {
    const { email: by } = await requireAdmin();
    return { rule: await saveRule((await params).id, await readBody(req), by) };
  });

export const DELETE = (_req: Request, { params }: Ctx) =>
  answer(async () => {
    const { email: by } = await requireAdmin();
    await deleteRule((await params).id, by);
    return { ok: true };
  });
