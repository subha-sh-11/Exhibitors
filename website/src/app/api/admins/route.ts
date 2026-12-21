import { addAdmin, changeAdmin, listAdmins, removeAdmin } from "@/backend/admins";
import { answer, readBody, requireAdmin } from "@/backend/http";

// Admins besides the owner.

export const GET = () =>
  answer(async () => {
    await requireAdmin();
    return { admins: await listAdmins() };
  });

// Body: email, password, name, phone
export const POST = (req: Request) =>
  answer(async () => {
    await requireAdmin();
    return { admin: await addAdmin(await readBody(req)) };
  });

// Body: id, and any of name, phone, password
export const PATCH = (req: Request) =>
  answer(async () => {
    await requireAdmin();
    return { admin: await changeAdmin(await readBody(req)) };
  });

export const DELETE = (req: Request) =>
  answer(async () => {
    const { email: by } = await requireAdmin();
    await removeAdmin(new URL(req.url).searchParams.get("id") ?? "", by);
    return { ok: true };
  });
