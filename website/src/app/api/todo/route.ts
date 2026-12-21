import { answer, requireAdmin } from "@/backend/http";
import { officeTodo } from "@/backend/todo";

// What's waiting for the admin.
export const GET = () =>
  answer(async () => {
    await requireAdmin();
    return officeTodo();
  });
