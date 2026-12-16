import { answer } from "@/lib/exhibitor/http";
import { repFrom } from "@/lib/exhibitor/reps";
import { repMe } from "@/lib/exhibitor/shows";

export const GET = (req: Request) => answer(async () => repMe(await repFrom(req)));
