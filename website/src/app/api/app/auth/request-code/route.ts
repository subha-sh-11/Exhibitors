import { requestCode } from "@/backend/access/phone";
import { answer, readBody } from "@/backend/http";

export const POST = (req: Request) => answer(async () => requestCode(await readBody(req)));
