import { answer, readBody, requireOffice, requireRight } from "@/backend/http";
import { getTheatre, saveTheatre } from "@/backend/theatres";

type Ctx = { params: Promise<{ id: string }> };

export const GET = (_req: Request, { params }: Ctx) =>
  answer(async () => {
    await requireOffice();
    return { theatre: await getTheatre((await params).id) };
  });

export const PATCH = (req: Request, { params }: Ctx) =>
  answer(async () => {
    await requireRight("run");
    return { theatre: await saveTheatre((await params).id, await readBody(req)) };
  });
