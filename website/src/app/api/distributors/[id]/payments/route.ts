import { addPayment, cancelPayment } from "@/backend/distributors";
import { answer, readBody, requireRight } from "@/backend/http";

type Ctx = { params: Promise<{ id: string }> };

export const POST = (req: Request, { params }: Ctx) =>
  answer(async () => {
    const by = await requireRight("money");
    return addPayment((await params).id, await readBody(req), by);
  });

// Cancels a payment. Body: paymentId, reason. It stays on record.
export const DELETE = (req: Request, { params }: Ctx) =>
  answer(async () => {
    const by = await requireRight("money");
    return cancelPayment((await params).id, await readBody(req), by);
  });
