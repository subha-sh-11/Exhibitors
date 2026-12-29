import type { PhoneUser } from "@/backend/access/phone";
import { isoDate } from "@/backend/core/input";
import { enterer, reach } from "@/backend/shows/phone";
import { getCashBook, managerFrom } from "./book";
import { addMoneyOut, correctMoneyOut, removeMoneyOut } from "./money-out";

// The cash book on the phone app. A manager has their own theatres' books, an admin every theatre's.

/** One day of a theatre's cash book, with what this person may change. */
export async function phoneCashBook(user: PhoneUser, theatreId: string, asked: string) {
  await reach(user, theatreId);
  const date = isoDate(asked);
  const { theatre, today, from, total, onlineBy, days } = await getCashBook(theatreId, { from: date, to: date });
  const day = days[0];
  const open = !user.managerId || from >= managerFrom();
  return {
    theatre: { id: theatre.id, name: theatre.name },
    date: from,
    today,
    cash: total,
    onlineBy,
    ticketTotal: day?.ticketTotal ?? 0,
    canteenTotal: day?.canteenTotal ?? 0,
    parkingTotal: day?.parkingTotal ?? 0,
    otherTotal: day?.otherTotal ?? 0,
    canAdd: open,
    entries: (day?.entries ?? []).map(({ managerId, ...e }) => ({ ...e, canChange: open && (!user.managerId || !!managerId) })),
  };
}

export async function phoneAddMoneyOut(user: PhoneUser, theatreId: string, body: Record<string, unknown>) {
  await reach(user, theatreId);
  return addMoneyOut(theatreId, enterer(user), body);
}

export async function phoneCorrectMoneyOut(user: PhoneUser, theatreId: string, id: string, body: Record<string, unknown>) {
  await reach(user, theatreId);
  return correctMoneyOut(theatreId, id, enterer(user), body);
}

export async function phoneRemoveMoneyOut(user: PhoneUser, theatreId: string, id: string) {
  await reach(user, theatreId);
  return removeMoneyOut(theatreId, id, enterer(user));
}
