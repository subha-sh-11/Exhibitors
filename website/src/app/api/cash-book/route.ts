import { listCashBooks } from "@/backend/cash-book/book";
import { answer, requireAdmin } from "@/backend/http";

// Every theatre's cash today.
export const GET = () =>
  answer(async () => {
    await requireAdmin();
    return { books: await listCashBooks() };
  });
