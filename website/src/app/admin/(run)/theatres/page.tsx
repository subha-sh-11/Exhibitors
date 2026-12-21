"use client";

import { use, useState } from "react";
import type { Rep } from "@/backend/reps";
import type { TheatreSummary } from "@/backend/theatres";
import { useApi } from "@/frontend/common/api";
import { Notice, PageHead, primary, secondary } from "@/frontend/common/ui";
import ImportDrawer from "@/frontend/theatres/ImportDrawer";
import { NewTheatreDrawer, TheatreDrawer } from "@/frontend/theatres/TheatreDrawer";
import TheatresTable, { type Only } from "@/frontend/theatres/TheatresTable";

const ONLY: Only[] = ["all", "noprice", "nomanager"];

/** ?only=nomanager opens on the theatres with no manager. */
export default function TheatresPage({ searchParams }: { searchParams: Promise<{ only?: string }> }) {
  const asked = use(searchParams).only as Only;
  const { data, error, load } = useApi<{ theatres: TheatreSummary[] }>("/api/theatres?summary");
  const { data: managerData, load: loadManagers } = useApi<{ managers: Rep[] }>("/api/managers");
  const [only, setOnly] = useState<Only>(ONLY.includes(asked) ? asked : "all");
  // A theatre's id, "new" to add one, or "import".
  const [open, setOpen] = useState<string | null>(null);

  const theatres = data?.theatres ?? [];
  const managers = managerData?.managers ?? [];
  const managersOf = (id: string) => managers.filter((m) => m.theatreIds.includes(id));
  const theatre = theatres.find((t) => t.id === open);
  const close = () => setOpen(null);

  return (
    <div className="space-y-5">
      <PageHead
        title="Theatres"
        actions={
          <>
            <button onClick={() => setOpen("import")} className={secondary}>Import from Excel</button>
            <button onClick={() => setOpen("new")} className={primary}>+ Add theatre</button>
          </>
        }
      >
        Usual ticket prices, seats and managers for each theatre. Its managers enter its shows on the app. A movie&apos;s own prices are set on the movie.
      </PageHead>
      {error && <Notice tone="error">{error}</Notice>}

      {data ? (
        <TheatresTable theatres={theatres} managersOf={managersOf} only={only} onOnly={setOnly} onOpen={setOpen} />
      ) : (
        !error && <p className="text-sm text-faint">Loading…</p>
      )}

      {open === "import" && <ImportDrawer onClose={close} onAdded={load} />}
      {open === "new" && (
        <NewTheatreDrawer
          onClose={close}
          onSaved={async (t) => {
            await load();
            setOpen(t.id);
          }}
        />
      )}
      {theatre && (
        <TheatreDrawer
          key={theatre.id}
          theatre={theatre}
          managers={managers}
          onClose={close}
          onChanged={() => Promise.all([load(), loadManagers()])}
        />
      )}
    </div>
  );
}
