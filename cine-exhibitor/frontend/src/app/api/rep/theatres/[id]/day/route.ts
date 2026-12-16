import { answer } from "@/lib/exhibitor/http";
import { repFrom } from "@/lib/exhibitor/reps";
import { repDay } from "@/lib/exhibitor/shows";

type Ctx = { params: Promise<{ id: string }> };

export const GET = (req: Request, { params }: Ctx) =>
  answer(async () => repDay(await repFrom(req), (await params).id, new URL(req.url).searchParams.get("date") ?? ""));
