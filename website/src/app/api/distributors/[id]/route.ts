import { deleteDistributor, getDistributor, saveDistributor } from "@/backend/distributors";
import { answer, readBody, requireRight } from "@/backend/http";

type Ctx = { params: Promise<{ id: string }> };

export const GET = (_req: Request, { params }: Ctx) =>
  answer(async () => {
    await requireRight("run", "money");
    return getDistributor((await params).id);
  });

export const PATCH = (req: Request, { params }: Ctx) =>
  answer(async () => {
    await requireRight("run");
    return { distributor: await saveDistributor((await params).id, await readBody(req)) };
  });

export const DELETE = (_req: Request, { params }: Ctx) =>
  answer(async () => {
    await requireRight("run");
    await deleteDistributor((await params).id);
    return { ok: true };
  });
