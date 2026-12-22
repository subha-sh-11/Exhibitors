import { deletedDistributors, listDistributors, saveDistributor } from "@/backend/distributors";
import { answer, readBody, requireAdmin } from "@/backend/http";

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
