import { answer, readBody, requireRight } from "@/backend/http";
import { addPerson, changePerson, listPeople, removePerson } from "@/backend/people";

// People who sign in to the website. Only an admin adds or changes them.

export const GET = () =>
  answer(async () => {
    await requireRight("team");
    return { people: await listPeople() };
  });

// Body: email, password, role, name, phone
export const POST = (req: Request) =>
  answer(async () => {
    await requireRight("team");
    return { person: await addPerson(await readBody(req)) };
  });

// Body: id, and any of name, phone, role, password
export const PATCH = (req: Request) =>
  answer(async () => {
    const by = await requireRight("team");
    return { person: await changePerson(await readBody(req), by) };
  });

export const DELETE = (req: Request) =>
  answer(async () => {
    const by = await requireRight("team");
    await removePerson(new URL(req.url).searchParams.get("id") ?? "", by);
    return { ok: true };
  });
