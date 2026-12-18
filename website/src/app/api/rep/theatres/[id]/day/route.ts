import { answer } from "@/backend/http";
import { repFrom } from "@/backend/reps";
import { repDay } from "@/backend/shows/rep";

type Ctx = { params: Promise<{ id: string }> };

export const GET = (req: Request, { params }: Ctx) =>
  answer(async () => repDay(await repFrom(req), (await params).id, new URL(req.url).searchParams.get("date") ?? ""));
