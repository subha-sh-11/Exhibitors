import { answer } from "@/backend/http";
import { repFrom } from "@/backend/reps";
import { repLines } from "@/backend/shows/rep";

type Ctx = { params: Promise<{ id: string }> };

// What a new show of a movie starts with at this theatre: its items, at the latest prices.
export const GET = (req: Request, { params }: Ctx) =>
  answer(async () => repLines(await repFrom(req), (await params).id, new URL(req.url).searchParams.get("movieId") ?? ""));
