import { answer, readBody } from "@/lib/exhibitor/http";
import { verifyCode } from "@/lib/exhibitor/reps";

export const POST = (req: Request) => answer(async () => verifyCode(await readBody(req)));
