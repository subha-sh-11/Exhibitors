import { answer, readBody } from "@/backend/http";
import { verifyCode } from "@/backend/reps";

export const POST = (req: Request) => answer(async () => verifyCode(await readBody(req)));
