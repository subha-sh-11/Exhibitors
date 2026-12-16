import { answer } from "@/lib/exhibitor/http";
import { repFrom } from "@/lib/exhibitor/reps";
import { repToday } from "@/lib/exhibitor/shows";

export const GET = (req: Request) => answer(async () => repToday(await repFrom(req)));
