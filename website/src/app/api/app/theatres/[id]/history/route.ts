import { phoneUser } from "@/backend/access/phone";
import { answer } from "@/backend/http";
import { phoneHistory } from "@/backend/shows/phone";

type Ctx = { params: Promise<{ id: string }> };

export const GET = (req: Request, { params }: Ctx) =>
  answer(async () => phoneHistory(await phoneUser(req), (await params).id));
