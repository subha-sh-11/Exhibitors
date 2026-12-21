import { changeBooking, deleteBooking, getBooking } from "@/backend/bookings";
import { answer, readBody, requireAdmin } from "@/backend/http";

type Ctx = { params: Promise<{ id: string }> };

export const GET = (_req: Request, { params }: Ctx) =>
  answer(async () => {
    await requireAdmin();
    return getBooking((await params).id);
  });

export const PATCH = (req: Request, { params }: Ctx) =>
  answer(async () => {
    const { email: by } = await requireAdmin();
    return changeBooking((await params).id, await readBody(req), by);
  });

export const DELETE = (_req: Request, { params }: Ctx) =>
  answer(async () => {
    const { email: by } = await requireAdmin();
    await deleteBooking((await params).id, by);
    return { ok: true };
  });
