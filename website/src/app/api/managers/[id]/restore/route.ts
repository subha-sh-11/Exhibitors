import { answer, requireRight } from "@/backend/http";
import { restoreRep } from "@/backend/reps";

type Ctx = { params: Promise<{ id: string }> };

// Undo: brings back a manager removed in the last hour, as they were.
export const POST = (_req: Request, { params }: Ctx) =>
  answer(async () => {
    await requireRight("run");
    return { manager: await restoreRep((await params).id, "manager") };
  });
