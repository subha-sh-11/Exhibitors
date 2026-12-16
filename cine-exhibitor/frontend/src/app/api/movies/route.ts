import { answer, readBody, requireAdmin, requireOffice } from "@/lib/exhibitor/http";
import { moviesWithIncome, saveMovie } from "@/lib/exhibitor/movies";

export const GET = () =>
  answer(async () => {
    await requireOffice();
    return { movies: await moviesWithIncome() };
  });

export const POST = (req: Request) =>
  answer(async () => {
    const by = await requireAdmin();
    return { movie: await saveMovie(null, await readBody(req), by) };
  });
