import { answer } from "@/backend/http";
import { repFrom } from "@/backend/reps";
import { repToday } from "@/backend/shows/rep";

// Today, or another day with ?date=YYYY-MM-DD.
export const GET = (req: Request) => answer(async () => repToday(await repFrom(req), new URL(req.url).searchParams.get("date")));
