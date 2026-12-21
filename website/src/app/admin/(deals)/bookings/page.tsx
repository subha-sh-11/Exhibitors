"use client";

import { use, useState } from "react";
import type { Booking } from "@/backend/bookings";
import BookingForm from "@/frontend/bookings/BookingForm";
import BookingTable from "@/frontend/bookings/BookingTable";
import { useApi } from "@/frontend/common/api";
import { useCan } from "@/frontend/common/OfficeRole";
import { card, field, Notice, PageHead, primary } from "@/frontend/common/ui";

/** ?movie=, ?distributor= or ?theatre= opens the form with that one already chosen. */
export default function BookingsPage({ searchParams }: { searchParams: Promise<{ movie?: string; distributor?: string; theatre?: string }> }) {
  const asked = use(searchParams);
  const runs = useCan("run");
  const [adding, setAdding] = useState(!!(asked.movie || asked.distributor || asked.theatre));
  const [search, setSearch] = useState("");
  const { data, error, loading, load } = useApi<{ bookings: Booking[] }>("/api/bookings");
  const all = data?.bookings ?? [];
  const bookings = all.filter((b) =>
    `${b.movieName} ${b.theatreName} ${b.theatrePlace} ${b.distributorName}`.toLowerCase().includes(search.trim().toLowerCase())
  );

  return (
    <div className="space-y-5">
      <PageHead title="Bookings" actions={runs && !adding && <button onClick={() => setAdding(true)} className={primary}>Add booking</button>}>
        Which distributor&apos;s movie plays at which theatre, and on what terms. Open a booking to see each day&apos;s collection and film hire.
      </PageHead>
      {runs && adding && (
        <div className={`${card} p-5`}>
          <BookingForm
            movieId={asked.movie}
            distributorId={asked.distributor}
            theatreId={asked.theatre}
            onCancel={() => setAdding(false)}
            onSaved={() => {
              setAdding(false);
              load();
            }}
          />
        </div>
      )}
      {error && <Notice tone="error">{error}</Notice>}
      {all.length > 8 && (
        <input aria-label="Search bookings" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search movie, theatre or distributor" className={`${field} max-w-xs`} />
      )}
      <BookingTable bookings={bookings} empty={loading ? "Loading…" : search ? "No booking matches that search." : runs ? "No bookings yet. Add the first one." : "No bookings yet. The manager adds them."} />
    </div>
  );
}
