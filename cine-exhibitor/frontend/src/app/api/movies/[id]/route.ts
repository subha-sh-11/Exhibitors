import { answer, readBody, requireAdmin, requireOffice } from "@/lib/exhibitor/http";
import { deleteMovie, getMovie, saveMovie } from "@/lib/exhibitor/movies";

type Ctx = { params: Promise<{ id: string }> };

export const GET = (_req: Request, { params }: Ctx) =>
  answer(async () => {
    await requireOffice();
    return { movie: await getMovie((await params).id) };
  });

export const PATCH = (req: Request, { params }: Ctx) =>
  answer(async () => {
    const by = await requireAdmin();
    return { movie: await saveMovie((await params).id, await readBody(req), by) };
  });

export const DELETE = (_req: Request, { params }: Ctx) =>
  answer(async () => {
    await requireAdmin();
    await deleteMovie((await params).id);
    return { ok: true };
  });
