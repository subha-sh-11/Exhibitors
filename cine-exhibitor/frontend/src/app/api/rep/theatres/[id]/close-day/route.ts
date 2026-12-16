import { answer, readBody } from "@/lib/exhibitor/http";
import { repFrom } from "@/lib/exhibitor/reps";
import { repCloseDay } from "@/lib/exhibitor/shows";

type Ctx = { params: Promise<{ id: string }> };

export const POST = (req: Request, { params }: Ctx) =>
  answer(async () => repCloseDay(await repFrom(req), (await params).id, await readBody(req)));
