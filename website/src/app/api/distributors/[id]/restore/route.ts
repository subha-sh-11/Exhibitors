import { setDistributorDeleted } from "@/backend/distributors";
import { answer, requireAdmin } from "@/backend/http";

type Ctx = { params: Promise<{ id: string }> };

// Brings back a deleted distributor, with everything it had.
export const POST = (_req: Request, { params }: Ctx) =>
  answer(async () => {
    const { email: by } = await requireAdmin();
    await setDistributorDeleted((await params).id, false, by);
    return { ok: true };
  });
