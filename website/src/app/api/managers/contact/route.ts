import { answer, readBody, requireAdmin } from "@/backend/http";
import { saveContact } from "@/backend/admins";

// Who the managers call for help. Body: name, phone
export const PUT = (req: Request) =>
  answer(async () => {
    await requireAdmin();
    return { contact: await saveContact(await readBody(req)) };
  });
