import { answer, requireOffice } from "@/backend/http";
import { movieReport } from "@/backend/shows/report";
import { can } from "@/shared/roles";

type Ctx = { params: Promise<{ id: string }> };

// The movie's daily report, one row per theatre. Query: date, or nothing for today.
export const GET = (req: Request, { params }: Ctx) =>
  answer(async () => {
    const who = await requireOffice();
    const date = new URL(req.url).searchParams.get("date");
    // A booking's terms only for those who may see bookings.
    return movieReport((await params).id, date, can(who.role, "run", "money"));
  });
