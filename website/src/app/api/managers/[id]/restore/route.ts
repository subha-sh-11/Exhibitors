import { answer, requireAdmin } from "@/backend/http";
import { restoreManager } from "@/backend/managers";

type Ctx = { params: Promise<{ id: string }> };

// Undo: brings back a manager removed in the last hour, as they were.
export const POST = (_req: Request, { params }: Ctx) =>
  answer(async () => {
    await requireAdmin();
    return { manager: await restoreManager((await params).id) };
  });
