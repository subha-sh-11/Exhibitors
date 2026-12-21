import { phoneUser } from "@/backend/access/phone";
import { answer, readBody } from "@/backend/http";
import { phoneRemoveShow, phoneSaveShow } from "@/backend/shows/phone";

type Ctx = { params: Promise<{ id: string }> };

export const PUT = (req: Request, { params }: Ctx) =>
  answer(async () => phoneSaveShow(await phoneUser(req), (await params).id, await readBody(req)));

export const DELETE = (req: Request, { params }: Ctx) =>
  answer(async () => phoneRemoveShow(await phoneUser(req), (await params).id, await readBody(req)));
