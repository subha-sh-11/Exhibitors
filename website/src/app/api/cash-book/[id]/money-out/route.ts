import { addMoneyOut } from "@/backend/cash-book/money-out";
import { answer, readBody, requireAdmin } from "@/backend/http";
import { adminName } from "@/backend/shows/save";

// { date, amount, kind, note }
export const POST = (req: Request, { params }: { params: Promise<{ id: string }> }) =>
  answer(async () => {
    const { name } = await requireAdmin();
    return addMoneyOut((await params).id, { managerId: null, name: adminName(name) }, await readBody(req));
  });
