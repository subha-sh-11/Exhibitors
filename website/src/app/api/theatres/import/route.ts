import { answer, requireAdmin } from "@/backend/http";
import { Problem } from "@/backend/core/problem";
import { importCentresList } from "@/backend/theatres";

// The centres list from Excel. save=1 adds the theatres; without it, it says what it would add.
export const POST = (req: Request) =>
  answer(async () => {
    const { email: by } = await requireAdmin();
    const form = await req.formData().catch(() => null);
    const file = form?.get("file");
    if (!(file instanceof File)) throw new Problem("Choose the Excel file first.");
    return importCentresList(
      await file.arrayBuffer(),
      {
        sheet: String(form?.get("sheet") ?? ""),
        firstDistrict: String(form?.get("firstDistrict") ?? ""),
        region: form?.get("region"),
        save: form?.get("save") === "1",
      },
      by
    );
  });
