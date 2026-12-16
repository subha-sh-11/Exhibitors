import { answer } from "@/lib/exhibitor/http";
import { repFrom } from "@/lib/exhibitor/reps";
import { repHistory } from "@/lib/exhibitor/shows";

type Ctx = { params: Promise<{ id: string }> };

export const GET = (req: Request, { params }: Ctx) =>
  answer(async () => repHistory(await repFrom(req), (await params).id));
