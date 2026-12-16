import { answer, readBody } from "@/backend/http";
import { repFrom } from "@/backend/reps";
import { repCloseDay } from "@/backend/shows/rep";

type Ctx = { params: Promise<{ id: string }> };

export const POST = (req: Request, { params }: Ctx) =>
  answer(async () => repCloseDay(await repFrom(req), (await params).id, await readBody(req)));
