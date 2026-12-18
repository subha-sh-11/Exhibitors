import { answer, readBody, requireOffice, requireRight } from "@/backend/http";
import { listTheatres, saveTheatre } from "@/backend/theatres";

export const GET = () =>
  answer(async () => {
    await requireOffice();
    return { theatres: await listTheatres() };
  });

export const POST = (req: Request) =>
  answer(async () => {
    await requireRight("run");
    return { theatre: await saveTheatre(null, await readBody(req)) };
  });
