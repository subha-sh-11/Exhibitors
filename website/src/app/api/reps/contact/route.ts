import { answer, readBody, requireRight } from "@/backend/http";
import { saveContact } from "@/backend/people";

// Who the representatives call. Body: name, phone
export const PUT = (req: Request) =>
  answer(async () => {
    await requireRight("run");
    return { contact: await saveContact(await readBody(req)) };
  });
