import { answer, readBody, requireAdmin } from "@/lib/exhibitor/http";
import { saveTheatre } from "@/lib/exhibitor/theatres";

type Ctx = { params: Promise<{ id: string }> };

export const PATCH = (req: Request, { params }: Ctx) =>
  answer(async () => {
    await requireAdmin();
    return { theatre: await saveTheatre((await params).id, await readBody(req)) };
  });
