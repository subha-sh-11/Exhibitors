import { phoneUser } from "@/backend/access/phone";
import { answer } from "@/backend/http";
import { phoneToday } from "@/backend/shows/phone";

// Today, or another day with ?date=YYYY-MM-DD.
export const GET = (req: Request) => answer(async () => phoneToday(await phoneUser(req), new URL(req.url).searchParams.get("date")));
