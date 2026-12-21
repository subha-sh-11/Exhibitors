import { answer, readBody, requireAdmin } from "@/backend/http";
import { adminName, removeShow, saveShow } from "@/backend/shows/save";
import { theatreDay } from "@/backend/shows/theatre-day";

type Ctx = { params: Promise<{ id: string; theatreId: string }> };

// One movie at one theatre on one day: its show times and what was entered. Query: date.
export const GET = (req: Request, { params }: Ctx) =>
  answer(async () => {
    await requireAdmin();
    const { id, theatreId } = await params;
    return theatreDay(id, theatreId, new URL(req.url).searchParams.get("date") ?? "");
  });

/** The admin entering or clearing a show for a theatre. */
const enterer = async () => ({ managerId: null, name: adminName((await requireAdmin()).name) });

// Enters a show: { date, screenId, slotKey, tickets, canteen, parking, other } or { didNotRun }.
export const PUT = (req: Request, { params }: Ctx) =>
  answer(async () => {
    const who = await enterer();
    const { id, theatreId } = await params;
    return saveShow(theatreId, who, { ...(await readBody(req)), movieId: id }, true);
  });

// Clears a show the movie had: { date, screenId, slotKey }.
export const DELETE = (req: Request, { params }: Ctx) =>
  answer(async () => {
    const who = await enterer();
    const { id, theatreId } = await params;
    return removeShow(theatreId, who, { ...(await readBody(req)), movieId: id });
  });
