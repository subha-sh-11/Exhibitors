import { answer, readBody, requireAdmin } from "@/lib/exhibitor/http";
import { getMovie } from "@/lib/exhibitor/movies";
import { getMoviePrices, saveMoviePrices, usualPrices } from "@/lib/exhibitor/theatres";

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
    const by = await requireAdmin();
    const { id } = await getMovie((await params).id);
    return saveMoviePrices(id, theatreOf(req), await readBody(req), by);
  });
