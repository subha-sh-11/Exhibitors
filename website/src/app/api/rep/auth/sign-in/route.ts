import { answer, readBody } from "@/backend/http";
import { signInWithPassword } from "@/backend/reps";

// Body: username, password
export const POST = (req: Request) => answer(async () => signInWithPassword(await readBody(req)));
