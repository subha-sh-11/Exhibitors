"use client";

import Link from "next/link";
import type { Booking } from "@/backend/bookings";
import { rs, shortDay } from "@/frontend/common/format";
import { card, openLink, openRow, td, tdRight, th, thRight } from "@/frontend/common/ui";

/** Bookings with what each has collected and its film hire so far. */
export default function BookingTable({
  bookings,
  empty,
  hide,
}: {
  bookings: Booking[];
  empty: string;
  /** The column the page is already about. */
  hide?: "movie" | "distributor";
}) {
  return (
    <div className={`${card} overflow-x-auto`}>
      <table className="w-full min-w-[820px]">
        <thead>
          <tr className="border-b border-line">
            <th className={th}>{hide === "movie" ? "Theatre" : "Movie and theatre"}</th>
            {hide !== "distributor" && <th className={th}>Distributor</th>}
            <th className={th}>Dates</th>
            <th className={th}>Terms</th>
            <th className={thRight}>Nett</th>
            <th className={thRight}>Film hire</th>
            <th className={thRight}>Theatre keeps</th>
          </tr>
        </thead>
        <tbody>
          {bookings.length === 0 && (
            <tr>
              <td colSpan={7} className="px-4 py-8 text-center text-sm text-faint">{empty}</td>
            </tr>
          )}
          {bookings.map((b) => (
            <tr key={b.id} className={openRow}>
              <td className={td}>
                <Link href={`/admin/bookings/${b.id}`} className={openLink}>
                  {hide === "movie" ? b.theatreName : b.movieName}
                </Link>
                <div className="text-xs text-faint">{hide === "movie" ? b.theatrePlace : [b.theatreName, b.theatrePlace].filter(Boolean).join(", ")}</div>
              </td>
              {hide !== "distributor" && (
                <td className={td}>
                  <Link href={`/admin/distributors/${b.distributorId}`} className="relative z-10 hover:text-brand-700 hover:underline">{b.distributorName}</Link>
                </td>
              )}
              <td className={`${td} whitespace-nowrap`}>{b.endsOn ? `${shortDay(b.startsOn)} to ${shortDay(b.endsOn)}` : `From ${shortDay(b.startsOn)}`}</td>
              <td className={td}>{b.termsText}</td>
              <td className={tdRight}>{rs(b.working.nett)}</td>
              <td className={tdRight}>{rs(b.working.hire)}</td>
              <td className={`${tdRight} font-semibold text-strong`}>{rs(Math.round((b.working.nett - b.working.hire) * 100) / 100)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
