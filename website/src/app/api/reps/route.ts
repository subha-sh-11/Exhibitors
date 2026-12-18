import { answer, readBody, requireRight } from "@/backend/http";
import { officeContact } from "@/backend/people";
import { listReps, saveRep } from "@/backend/reps";

export const GET = () =>
  answer(async () => {
    await requireRight("run");
    const [reps, contact] = await Promise.all([listReps(), officeContact()]);
    return { reps, contact };
  });

export const POST = (req: Request) =>
  answer(async () => {
    await requireRight("run");
    return { rep: await saveRep(null, await readBody(req)) };
  });
