import { officeContact } from "@/backend/admins";
import { answer, readBody, requireAdmin } from "@/backend/http";
import { listManagers, saveManager } from "@/backend/managers";

// Managers: they sign in on the phone app and enter their theatres' shows.

/** The managers, and who they call for help. */
export const GET = () =>
  answer(async () => {
    await requireAdmin();
    const [managers, contact] = await Promise.all([listManagers(), officeContact()]);
    return { managers, contact };
  });

// Body: name, phone, username, password, active, theatreIds
export const POST = (req: Request) =>
  answer(async () => {
    await requireAdmin();
    return { manager: await saveManager(null, await readBody(req)) };
  });
