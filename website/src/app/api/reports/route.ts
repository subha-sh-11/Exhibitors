import { answer, requireAdmin } from "@/backend/http";
import { readAsk, readView, report } from "@/backend/reports/sums";

// Shows added up by state, region, theatre or movie. Query: by, from, to, state, region, theatreId, movieId.
export const GET = (req: Request) =>
  answer(async () => {
    await requireAdmin();
    const q = new URL(req.url).searchParams;
    return report(readAsk(q), readView(q.get("by")));
  });
