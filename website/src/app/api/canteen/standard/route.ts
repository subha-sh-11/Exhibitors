import { addStandardItems } from "@/backend/canteen/change";
import { answer, readBody, requireAdmin } from "@/backend/http";

// Gives a theatre's canteen the usual list: { theatreId }
export const POST = (req: Request) =>
  answer(async () => {
    await requireAdmin();
    return addStandardItems(String((await readBody(req)).theatreId ?? ""));
  });
