import { answer, readBody, requireOffice, requireRight } from "@/backend/http";
import { decideShows, officeShows } from "@/backend/shows/office";
import { can } from "@/shared/roles";

// Shows for the office. Query: from, to (YYYY-MM-DD, inclusive), theatreId, movieId.
export const GET = (req: Request) =>
  answer(async () => {
    const { role } = await requireOffice();
    const q = new URL(req.url).searchParams;
    const pick = (key: string) => q.get(key) || undefined;
    return officeShows(
      { from: pick("from"), to: pick("to"), theatreId: pick("theatreId"), movieId: pick("movieId") },
      can(role, "run")
    );
  });

// { action: "approve" | "send_back", ids, note }
export const POST = (req: Request) => answer(async () => decideShows(await readBody(req), await requireRight("run")));
