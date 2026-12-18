import { listAccounts, saveAccount } from "@/backend/bank";
import { answer, readBody, requireRight } from "@/backend/http";

// Bank accounts are for whoever handles the money.
export const GET = () =>
  answer(async () => {
    await requireRight("money");
    return { accounts: await listAccounts() };
  });

export const POST = (req: Request) =>
  answer(async () => {
    const by = await requireRight("money");
    return { account: await saveAccount(null, await readBody(req), by) };
  });
