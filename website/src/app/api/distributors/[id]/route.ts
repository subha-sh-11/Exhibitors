import { getDistributor, saveDistributor, setDistributorDeleted } from "@/backend/distributors";
import { answer, readBody, requireAdmin } from "@/backend/http";

type Ctx = { params: Promise<{ id: string }> };

export const GET = (_req: Request, { params }: Ctx) =>
  answer(async () => {
    await requireAdmin();
    return getDistributor((await params).id);
  });

export const PATCH = (req: Request, { params }: Ctx) =>
  answer(async () => {
    await requireAdmin();
    return { distributor: await saveDistributor((await params).id, await readBody(req)) };
  });

/** Their bookings and payments are kept, and /restore brings them back. */
export const DELETE = (_req: Request, { params }: Ctx) =>
  answer(async () => {
    const { email: by } = await requireAdmin();
    await setDistributorDeleted((await params).id, true, by);
    return { ok: true };
  });
