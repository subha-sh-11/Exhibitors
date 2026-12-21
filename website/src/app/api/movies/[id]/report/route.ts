import { answer, requireAdmin } from "@/backend/http";
import { movieReport } from "@/backend/shows/report";

type Ctx = { params: Promise<{ id: string }> };

// The movie's daily report, one row per theatre. Query: date, or nothing for today.
export const GET = (req: Request, { params }: Ctx) =>
  answer(async () => {
    await requireAdmin();
    return movieReport((await params).id, new URL(req.url).searchParams.get("date"));
  });
