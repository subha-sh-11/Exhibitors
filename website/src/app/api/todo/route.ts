import { answer, requireOffice } from "@/backend/http";
import { officeTodo } from "@/backend/todo";

// What's waiting for the person signed in, by their role.
export const GET = () => answer(async () => officeTodo((await requireOffice()).role));
