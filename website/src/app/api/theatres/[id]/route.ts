import { answer, readBody, requireRight } from "@/backend/http";
import { saveTheatre } from "@/backend/theatres";

type Ctx = { params: Promise<{ id: string }> };

export const PATCH = (req: Request, { params }: Ctx) =>
  answer(async () => {
    await requireRight("run");
    return { theatre: await saveTheatre((await params).id, await readBody(req)) };
  });
