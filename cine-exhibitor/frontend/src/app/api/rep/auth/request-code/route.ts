import { answer, readBody } from "@/lib/exhibitor/http";
import { requestCode } from "@/lib/exhibitor/reps";

export const POST = (req: Request) => answer(async () => requestCode(await readBody(req)));
