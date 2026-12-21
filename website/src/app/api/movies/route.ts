import { answer, readBody, requireAdmin } from "@/backend/http";
import { moviesWithIncome, saveMovie } from "@/backend/movies";

export const GET = () =>
  answer(async () => {
    await requireAdmin();
    return { movies: await moviesWithIncome() };
  });

export const POST = (req: Request) =>
  answer(async () => {
    const { email: by } = await requireAdmin();
    return { movie: await saveMovie(null, await readBody(req), by) };
  });
