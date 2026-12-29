import { answer, readBody, requireAdmin } from "@/backend/http";
import { saveRule } from "@/backend/sharing/store";

export const POST = (req: Request) =>
  answer(async () => {
    const { email: by } = await requireAdmin();
    return { rule: await saveRule(null, await readBody(req), by) };
  });
