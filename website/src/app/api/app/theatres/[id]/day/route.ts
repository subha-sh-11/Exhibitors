import { phoneUser } from "@/backend/access/phone";
import { answer } from "@/backend/http";
import { phoneDay } from "@/backend/shows/phone";

type Ctx = { params: Promise<{ id: string }> };

export const GET = (req: Request, { params }: Ctx) =>
  answer(async () => phoneDay(await phoneUser(req), (await params).id, new URL(req.url).searchParams.get("date") ?? ""));
