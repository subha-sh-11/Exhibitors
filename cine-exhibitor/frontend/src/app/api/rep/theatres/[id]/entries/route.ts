import { answer, readBody } from "@/lib/exhibitor/http";
import { repFrom } from "@/lib/exhibitor/reps";
import { repRemoveShow, repSaveShow } from "@/lib/exhibitor/shows";

type Ctx = { params: Promise<{ id: string }> };

export const PUT = (req: Request, { params }: Ctx) =>
  answer(async () => repSaveShow(await repFrom(req), (await params).id, await readBody(req)));

export const DELETE = (req: Request, { params }: Ctx) =>
  answer(async () => repRemoveShow(await repFrom(req), (await params).id, await readBody(req)));
