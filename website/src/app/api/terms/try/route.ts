import { answer, readBody, requireAdmin } from "@/backend/http";
import { tryTerms } from "@/backend/sharing/store";

/** What the rules give for a made-up week or block. Body: movieId, screenId, period, net. */
export const POST = (req: Request) =>
  answer(async () => {
    await requireAdmin();
    return tryTerms(await readBody(req));
  });
