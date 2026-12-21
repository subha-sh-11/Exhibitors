import { phoneUser } from "@/backend/access/phone";
import { phoneCashBook } from "@/backend/cash-book/phone";
import { answer } from "@/backend/http";

// One day of the theatre's cash book. Query: date (YYYY-MM-DD).
export const GET = (req: Request, { params }: { params: Promise<{ id: string }> }) =>
  answer(async () => phoneCashBook(await phoneUser(req), (await params).id, new URL(req.url).searchParams.get("date") ?? ""));
