import { deletedDistributors, listDistributors, saveDistributor } from "@/backend/distributors";
import { answer, readBody, requireAdmin } from "@/backend/http";

// Seen by whoever makes the deals and whoever pays for them.
export const GET = () =>
  answer(async () => {
    await requireAdmin();
    const [distributors, deleted] = await Promise.all([listDistributors(), deletedDistributors()]);
    return { distributors, deleted };
  });

export const POST = (req: Request) =>
  answer(async () => {
    await requireAdmin();
    return { distributor: await saveDistributor(null, await readBody(req)) };
  });
