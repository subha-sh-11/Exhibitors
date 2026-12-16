import { answer } from "@/lib/exhibitor/http";
import { repFrom } from "@/lib/exhibitor/reps";
import { repLines } from "@/lib/exhibitor/shows";

type Ctx = { params: Promise<{ id: string }> };

// What a new show of a movie starts with at this theatre: its items, at the latest prices.
export const GET = (req: Request, { params }: Ctx) =>
  answer(async () => repLines(await repFrom(req), (await params).id, new URL(req.url).searchParams.get("movieId") ?? ""));
