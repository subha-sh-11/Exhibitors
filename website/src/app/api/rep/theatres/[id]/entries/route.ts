import { answer, readBody } from "@/backend/http";
import { repFrom } from "@/backend/reps";
import { repRemoveShow, repSaveShow } from "@/backend/shows/rep";

type Ctx = { params: Promise<{ id: string }> };

export const PUT = (req: Request, { params }: Ctx) =>
  answer(async () => repSaveShow(await repFrom(req), (await params).id, await readBody(req)));

export const DELETE = (req: Request, { params }: Ctx) =>
  answer(async () => repRemoveShow(await repFrom(req), (await params).id, await readBody(req)));
