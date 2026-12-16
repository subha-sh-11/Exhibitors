import { answer } from "@/backend/http";
import { repFrom } from "@/backend/reps";
import { repHistory } from "@/backend/shows/rep";

type Ctx = { params: Promise<{ id: string }> };

export const GET = (req: Request, { params }: Ctx) =>
  answer(async () => repHistory(await repFrom(req), (await params).id));
