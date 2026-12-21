import { phoneUser } from "@/backend/access/phone";
import { answer, readBody } from "@/backend/http";
import { phoneCloseDay } from "@/backend/shows/phone";

type Ctx = { params: Promise<{ id: string }> };

export const POST = (req: Request, { params }: Ctx) =>
  answer(async () => phoneCloseDay(await phoneUser(req), (await params).id, await readBody(req)));
