import { answer, readBody, requireOffice } from "@/backend/http";
import { Problem } from "@/backend/core/problem";
import { officeRemoveShow, officeSaveShow } from "@/backend/shows/rep";
import { theatreDay } from "@/backend/shows/theatre-day";
import { can, ROLES } from "@/shared/roles";

type Ctx = { params: Promise<{ id: string; theatreId: string }> };

// One movie at one theatre on one day: its show times and what was entered. Query: date.
export const GET = (req: Request, { params }: Ctx) =>
  answer(async () => {
    const who = await requireOffice();
    const { id, theatreId } = await params;
    const date = new URL(req.url).searchParams.get("date") ?? "";
    return theatreDay(id, theatreId, date, { canRun: can(who.role, "run"), withDeals: can(who.role, "run", "money") });
  });

/** Only those who approve shows may enter them for a theatre. */
async function enterer() {
  const who = await requireOffice();
  if (!can(who.role, "run")) throw new Problem(`Your role, ${ROLES[who.role].name}, can't do this. Ask the admin.`, 403);
  return who;
}

// The office entering a show: { date, screenId, slotKey, tickets, canteen, parking, other } or { didNotRun }.
export const PUT = (req: Request, { params }: Ctx) =>
  answer(async () => {
    const who = await enterer();
    const { id, theatreId } = await params;
    const body = await readBody(req);
    return officeSaveShow(who.name ? `${who.name} (office)` : "The office", theatreId, { ...body, movieId: id });
  });

// Clears a show the movie had: { date, screenId, slotKey }.
export const DELETE = (req: Request, { params }: Ctx) =>
  answer(async () => {
    await enterer();
    const { id, theatreId } = await params;
    return officeRemoveShow(theatreId, { ...(await readBody(req)), movieId: id });
  });
