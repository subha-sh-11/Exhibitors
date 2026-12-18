import { answer, readBody, requireRight } from "@/backend/http";
import { assignTheatre } from "@/backend/reps";
import { getTheatre } from "@/backend/theatres";

type Ctx = { params: Promise<{ id: string }> };

// { repId } gives the theatre to a representative; null leaves it with nobody.
export const PUT = (req: Request, { params }: Ctx) =>
  answer(async () => {
    await requireRight("run");
    const { id } = await getTheatre((await params).id);
    const { repId } = await readBody(req);
    await assignTheatre(id, typeof repId === "string" && repId ? repId : null);
    return { ok: true };
  });
