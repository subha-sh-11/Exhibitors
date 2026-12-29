import { phoneUser } from "@/backend/access/phone";
import { phoneStandardItems } from "@/backend/canteen/phone";
import { answer } from "@/backend/http";

// Gives the theatre's canteen the usual list.
export const POST = (req: Request, { params }: { params: Promise<{ id: string }> }) =>
  answer(async () => phoneStandardItems(await phoneUser(req), (await params).id));
