import { answer, requireAdmin } from "@/backend/http";
import { setTheatreDeleted } from "@/backend/theatres";

type Ctx = { params: Promise<{ id: string }> };

// Brings back a deleted theatre, with everything it had.
export const POST = (_req: Request, { params }: Ctx) =>
  answer(async () => {
    await requireAdmin();
    await setTheatreDeleted((await params).id, false);
    return { ok: true };
  });
