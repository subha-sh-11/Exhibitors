import { answer, readBody } from "@/backend/http";
import { requestCode } from "@/backend/reps";

export const POST = (req: Request) => answer(async () => requestCode(await readBody(req)));
