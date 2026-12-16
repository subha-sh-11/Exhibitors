import { answer, readBody, requireAdmin } from "@/lib/exhibitor/http";
import { assignTheatre } from "@/lib/exhibitor/reps";
import { getTheatre } from "@/lib/exhibitor/theatres";

type Ctx = { params: Promise<{ id: string }> };

// { repId } gives the theatre to a representative; null leaves it with nobody.
export const PUT = (req: Request, { params }: Ctx) =>
  answer(async () => {
    await requireAdmin();
    const { id } = await getTheatre((await params).id);
    const { repId } = await readBody(req);
    await assignTheatre(id, typeof repId === "string" && repId ? repId : null);
    return { ok: true };
  });
