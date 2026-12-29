import { phoneUser } from "@/backend/access/phone";
import { phoneCanteen, phoneSaveCanteen } from "@/backend/canteen/phone";
import { answer, readBody } from "@/backend/http";

type Ctx = { params: Promise<{ id: string }> };

// One day of the theatre's canteen book. Query: date (YYYY-MM-DD).
export const GET = (req: Request, { params }: Ctx) =>
  answer(async () => phoneCanteen(await phoneUser(req), (await params).id, new URL(req.url).searchParams.get("date") ?? ""));

// The day's stock: { date, items: [{ itemId, opening, received, sold, wasted, closing }] }
export const PUT = (req: Request, { params }: Ctx) =>
  answer(async () => phoneSaveCanteen(await phoneUser(req), (await params).id, await readBody(req)));
