import { signInWithPassword } from "@/backend/access/phone";
import { answer, readBody } from "@/backend/http";

// Body: username, password
export const POST = (req: Request) => answer(async () => signInWithPassword(req, await readBody(req)));
