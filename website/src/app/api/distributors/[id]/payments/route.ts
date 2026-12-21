import { addPayment, cancelPayment } from "@/backend/distributors";
import { answer, readBody, requireAdmin } from "@/backend/http";

type Ctx = { params: Promise<{ id: string }> };

export const POST = (req: Request, { params }: Ctx) =>
  answer(async () => {
    const { email: by } = await requireAdmin();
    return addPayment((await params).id, await readBody(req), by);
  });

// Cancels a payment. Body: paymentId, reason. It stays on record.
export const DELETE = (req: Request, { params }: Ctx) =>
  answer(async () => {
    const { email: by } = await requireAdmin();
    return cancelPayment((await params).id, await readBody(req), by);
  });
