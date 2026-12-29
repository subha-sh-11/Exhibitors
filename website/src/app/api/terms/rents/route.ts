import { answer, readBody, requireAdmin } from "@/backend/http";
import { saveRents } from "@/backend/sharing/store";

/** Saves the rents changed on the grid. Body: rents, each with screenId, distributorId or none, and amount. */
export const PUT = (req: Request) =>
  answer(async () => {
    const { email: by } = await requireAdmin();
    return { rents: await saveRents(await readBody(req), by) };
  });
