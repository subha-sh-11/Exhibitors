import { answer, readBody, requireAdmin } from "@/lib/exhibitor/http";
import { listReps, saveRep } from "@/lib/exhibitor/reps";

export const GET = () =>
  answer(async () => {
    await requireAdmin();
    return { reps: await listReps() };
  });

export const POST = (req: Request) =>
  answer(async () => {
    await requireAdmin();
    return { rep: await saveRep(null, await readBody(req)) };
  });
