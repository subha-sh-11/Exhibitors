import { answer, requireAdmin } from "@/backend/http";
import { termsPage } from "@/backend/sharing/store";

// The Terms page: the sharing rules, the rents, and the theatres, distributors and movies they name.
export const GET = () =>
  answer(async () => {
    await requireAdmin();
    return termsPage();
  });
