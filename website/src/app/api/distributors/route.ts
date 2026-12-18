import { listDistributors, saveDistributor } from "@/backend/distributors";
import { answer, readBody, requireRight } from "@/backend/http";

// Seen by whoever makes the deals and whoever pays for them.
export const GET = () =>
  answer(async () => {
    await requireRight("run", "money");
    return { distributors: await listDistributors() };
  });

export const POST = (req: Request) =>
  answer(async () => {
    await requireRight("run");
    return { distributor: await saveDistributor(null, await readBody(req)) };
  });
