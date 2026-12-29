import { answer, readBody, requireAdmin } from "@/backend/http";
import { movieDistributors, saveMovieDistributors } from "@/backend/sharing/store";

type Ctx = { params: Promise<{ id: string }> };

// Who distributes a movie in each area, and at any theatre where it differs.
export const GET = (_req: Request, { params }: Ctx) =>
  answer(async () => {
    await requireAdmin();
    return movieDistributors((await params).id);
  });

export const PUT = (req: Request, { params }: Ctx) =>
  answer(async () => {
    await requireAdmin();
    return saveMovieDistributors((await params).id, await readBody(req));
  });
