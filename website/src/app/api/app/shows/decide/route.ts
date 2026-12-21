import { phoneUser } from "@/backend/access/phone";
import { answer, readBody } from "@/backend/http";
import { phoneDecide } from "@/backend/shows/phone";

// An admin deciding on shows: { action: "approve" | "send_back" | "reopen", ids, note }
export const POST = (req: Request) => answer(async () => phoneDecide(await phoneUser(req), await readBody(req)));
