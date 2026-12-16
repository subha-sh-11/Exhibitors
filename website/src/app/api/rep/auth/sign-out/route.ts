import { answer } from "@/backend/http";
import { signOut } from "@/backend/reps";

export const POST = (req: Request) => answer(() => signOut(req));
