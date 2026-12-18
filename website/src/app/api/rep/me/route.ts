import { answer } from "@/backend/http";
import { repFrom } from "@/backend/reps";
import { repMe } from "@/backend/shows/rep";

export const GET = (req: Request) => answer(async () => repMe(await repFrom(req)));
