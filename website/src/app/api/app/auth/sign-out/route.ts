import { signOut } from "@/backend/access/phone";
import { answer } from "@/backend/http";

export const POST = (req: Request) => answer(() => signOut(req));
