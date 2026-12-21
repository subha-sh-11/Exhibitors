import { answer, readBody, requireAdmin } from "@/backend/http";
import { deletedTheatres, listTheatreSummaries, listTheatres, saveTheatre } from "@/backend/theatres";

/** ?summary adds what the Theatres page shows: list numbers, ticket prices, full house, and what's deleted. */
export const GET = (req: Request) =>
  answer(async () => {
    await requireAdmin();
    if (!new URL(req.url).searchParams.has("summary")) return { theatres: await listTheatres() };
    const [theatres, deleted] = await Promise.all([listTheatreSummaries(), deletedTheatres()]);
    return { theatres, deleted };
  });

export const POST = (req: Request) =>
  answer(async () => {
    await requireAdmin();
    return { theatre: await saveTheatre(null, await readBody(req)) };
  });
