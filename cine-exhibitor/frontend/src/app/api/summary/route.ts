import { answer, requireOffice } from "@/lib/exhibitor/http";
import { officeSummary, officeToday } from "@/lib/exhibitor/shows";

// Income added up by day, movie and theatre. Query: from, to, theatreId, movieId.
export const GET = (req: Request) =>
  answer(async () => {
    await requireOffice();
    const q = new URL(req.url).searchParams;
    const pick = (key: string) => q.get(key) || undefined;
    const filter = { from: pick("from"), to: pick("to"), theatreId: pick("theatreId"), movieId: pick("movieId") };
    const [summary, today] = await Promise.all([officeSummary(filter), officeToday()]);
    return { ...summary, today };
  });
