import { addEntry, cancelEntry } from "@/backend/bank";
import { answer, readBody, requireRight } from "@/backend/http";

type Ctx = { params: Promise<{ id: string }> };

export const POST = (req: Request, { params }: Ctx) =>
  answer(async () => {
    const by = await requireRight("money");
    await addEntry((await params).id, await readBody(req), by);
    return { ok: true };
  });

// Cancels an entry. Body: entryId, reason. It stays on record.
export const DELETE = (req: Request, { params }: Ctx) =>
  answer(async () => {
    const by = await requireRight("money");
    await cancelEntry((await params).id, await readBody(req), by);
    return { ok: true };
  });
