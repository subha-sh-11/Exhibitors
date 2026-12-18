import { answer } from "@/backend/http";
import { repFrom } from "@/backend/reps";
import { repToday } from "@/backend/shows/rep";

export const GET = (req: Request) => answer(async () => repToday(await repFrom(req)));
