import { answer, readBody, requireAdmin, requireOffice } from "@/lib/exhibitor/http";
import { decideShows, officeShows } from "@/lib/exhibitor/shows";

// Shows for the office. Query: from, to (YYYY-MM-DD, inclusive), theatreId, movieId.
export const GET = (req: Request) =>
  answer(async () => {
    await requireOffice();
    const q = new URL(req.url).searchParams;
    const pick = (key: string) => q.get(key) || undefined;
    return officeShows({ from: pick("from"), to: pick("to"), theatreId: pick("theatreId"), movieId: pick("movieId") });
  });

// { action: "approve" | "send_back", ids, note }
export const POST = (req: Request) => answer(async () => decideShows(await readBody(req), await requireAdmin()));
