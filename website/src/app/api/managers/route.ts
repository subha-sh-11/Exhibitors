import { answer, readBody, requireRight } from "@/backend/http";
import { listReps, saveRep } from "@/backend/reps";

// Managers: they sign in on the phone app with their number and a code, and look at their theatres.

export const GET = () =>
  answer(async () => {
    await requireRight("run");
    return { managers: await listReps("manager") };
  });

export const POST = (req: Request) =>
  answer(async () => {
    await requireRight("run");
    return { manager: await saveRep(null, await readBody(req), "manager") };
  });
