import { answer } from "@/lib/exhibitor/http";
import { signOut } from "@/lib/exhibitor/reps";

export const POST = (req: Request) => answer(() => signOut(req));
