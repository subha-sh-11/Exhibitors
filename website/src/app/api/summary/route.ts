import { answer, requireAdmin } from "@/backend/http";
import { officeSummary, officeToday } from "@/backend/shows/office";

// Income added up by day, movie, theatre and region. Query: from, to, theatreId, movieId.
export const GET = (req: Request) =>
  answer(async () => {
    await requireAdmin();
    const q = new URL(req.url).searchParams;
    const pick = (key: string) => q.get(key) || undefined;
    const filter = { from: pick("from"), to: pick("to"), theatreId: pick("theatreId"), movieId: pick("movieId") };
    const [summary, today] = await Promise.all([officeSummary(filter), officeToday()]);
    return { ...summary, today };
  });
