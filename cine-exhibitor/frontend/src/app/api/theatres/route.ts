import { answer, readBody, requireAdmin, requireOffice } from "@/lib/exhibitor/http";
import { listTheatres, saveTheatre } from "@/lib/exhibitor/theatres";

export const GET = () =>
  answer(async () => {
    await requireOffice();
    return { theatres: await listTheatres() };
  });

export const POST = (req: Request) =>
  answer(async () => {
    await requireAdmin();
    return { theatre: await saveTheatre(null, await readBody(req)) };
  });
