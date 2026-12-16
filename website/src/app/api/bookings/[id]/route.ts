import { changeBooking, deleteBooking, getBooking } from "@/backend/bookings";
import { answer, readBody, requireRight } from "@/backend/http";

type Ctx = { params: Promise<{ id: string }> };

export const GET = (_req: Request, { params }: Ctx) =>
  answer(async () => {
    await requireRight("run", "money");
    return getBooking((await params).id);
  });

export const PATCH = (req: Request, { params }: Ctx) =>
  answer(async () => {
    const by = await requireRight("run");
    return changeBooking((await params).id, await readBody(req), by);
  });

export const DELETE = (_req: Request, { params }: Ctx) =>
  answer(async () => {
    const by = await requireRight("run");
    await deleteBooking((await params).id, by);
    return { ok: true };
  });
