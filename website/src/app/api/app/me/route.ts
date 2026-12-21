import { phoneUser } from "@/backend/access/phone";
import { answer } from "@/backend/http";
import { phoneMe } from "@/backend/shows/phone";

export const GET = (req: Request) => answer(async () => phoneMe(await phoneUser(req)));
