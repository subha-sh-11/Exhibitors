import { answer, readBody, requireOffice, requireRight } from "@/backend/http";
import { moviesWithIncome, saveMovie } from "@/backend/movies";

export const GET = () =>
  answer(async () => {
    await requireOffice();
    return { movies: await moviesWithIncome() };
  });

export const POST = (req: Request) =>
  answer(async () => {
    const by = await requireRight("run");
    return { movie: await saveMovie(null, await readBody(req), by) };
  });
