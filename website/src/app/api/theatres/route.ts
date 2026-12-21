import { answer, readBody, requireOffice, requireRight } from "@/backend/http";
import { listTheatreSummaries, listTheatres, saveTheatre } from "@/backend/theatres";

/** ?summary adds what the Theatres page shows: list numbers, ticket prices and full house. */
export const GET = (req: Request) =>
  answer(async () => {
    await requireOffice();
    return { theatres: new URL(req.url).searchParams.has("summary") ? await listTheatreSummaries() : await listTheatres() };
  });

export const POST = (req: Request) =>
  answer(async () => {
    await requireRight("run");
    return { theatre: await saveTheatre(null, await readBody(req)) };
  });
