import { answer, readBody, requireAdmin } from "@/backend/http";
import { getMovie } from "@/backend/movies";
import { getMoviePrices, saveMoviePrices, usualPrices } from "@/backend/theatres";

type Ctx = { params: Promise<{ id: string }> };

// A movie's own prices. Query: theatreId, or nothing for every theatre.
const theatreOf = (req: Request) => new URL(req.url).searchParams.get("theatreId") ?? "";

export const GET = (req: Request, { params }: Ctx) =>
  answer(async () => {
    await requireAdmin();
    const { id } = await getMovie((await params).id);
    const [own, usual] = await Promise.all([getMoviePrices(id, theatreOf(req)), usualPrices(id, theatreOf(req))]);
    return { ...own, usual };
  });

export const PUT = (req: Request, { params }: Ctx) =>
  answer(async () => {
    const { email: by } = await requireAdmin();
    const { id } = await getMovie((await params).id);
    return saveMoviePrices(id, theatreOf(req), await readBody(req), by);
  });
