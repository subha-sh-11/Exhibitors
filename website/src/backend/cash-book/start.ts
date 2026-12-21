import { query } from "@/backend/core/db";
import { readMoney } from "@/backend/core/input";
import { Problem } from "@/backend/core/problem";
import { openTheatre } from "@/backend/theatres";

/** Sets the cash that was already at a theatre when its book began. Only an admin does this. */
export async function setStartingCash(theatreId: string, by: string, body: Record<string, unknown>) {
  await openTheatre(theatreId);
  // Left out or empty would otherwise count as 0 and wipe it.
  if (String(body.startingCash ?? "").trim() === "") throw new Problem("Type the starting cash, or 0 if there was none.");
  const amount = readMoney(body.startingCash, "Starting cash");
  await query("UPDATE theatres SET cash_start = $2, cash_start_by = $3 WHERE id::text = $1", [theatreId, amount, by]);
  return { ok: true };
}
