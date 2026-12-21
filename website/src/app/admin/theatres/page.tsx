"use client";

import { use, useState } from "react";
import type { Manager } from "@/backend/managers";
import type { TheatreSummary } from "@/backend/theatres";
import { useApi } from "@/frontend/common/api";
import { DeletedList, useDeleting, type DeletedItem } from "@/frontend/common/Deleted";
import { Notice, PageHead, primary, secondary } from "@/frontend/common/ui";
import ImportDrawer from "@/frontend/theatres/ImportDrawer";
import { NewTheatreDrawer, TheatreDrawer } from "@/frontend/theatres/TheatreDrawer";
import TheatresTable, { type Only } from "@/frontend/theatres/TheatresTable";

const ONLY: Only[] = ["all", "noprice", "nomanager"];

/** ?only=nomanager opens on the theatres with no manager. */
export default function TheatresPage({ searchParams }: { searchParams: Promise<{ only?: string }> }) {
  const asked = use(searchParams).only as Only;
  const { data, error, load } = useApi<{ theatres: TheatreSummary[]; deleted: DeletedItem[] }>("/api/theatres?summary");
  const { data: managerData, load: loadManagers } = useApi<{ managers: Manager[] }>("/api/managers");
  const [only, setOnly] = useState<Only>(ONLY.includes(asked) ? asked : "all");
  // A theatre's id, "new" to add one, or "import".
  const [open, setOpen] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const deleting = useDeleting("/api/theatres", () => Promise.all([load(), loadManagers()]));

  const theatres = data?.theatres ?? [];
  const managers = managerData?.managers ?? [];
  const managersOf = (id: string) => managers.filter((m) => m.theatreIds.includes(id));
  const theatre = theatres.find((t) => t.id === open);
  const close = () => setOpen(null);
  const show = (id: string, edit = false) => {
    setEditing(edit);
    setOpen(id);
  };
  const remove = async (t: TheatreSummary) => {
    const what = "It leaves every list, and its managers can't enter its shows any more. Shows already entered stay in your reports.";
    if (await deleting.remove(t, what)) close();
  };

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
      {deleting.notice}

      {data ? (
        <>
          <TheatresTable theatres={theatres} managersOf={managersOf} only={only} onOnly={setOnly} onOpen={show} onEdit={(id) => show(id, true)} onDelete={remove} />
          <DeletedList title="Deleted theatres" items={data.deleted} busy={deleting.busy} onBringBack={deleting.bringBack} />
        </>
      ) : (
        !error && <p className="text-sm text-faint">Loading…</p>
      )}

      {open === "import" && <ImportDrawer onClose={close} onAdded={load} />}
      {open === "new" && (
        <NewTheatreDrawer
          onClose={close}
          onSaved={async (t) => {
            await load();
            show(t.id);
          }}
        />
      )}
      {theatre && (
        <TheatreDrawer
          key={theatre.id}
          theatre={theatre}
          managers={managers}
          startEditing={editing}
          onClose={close}
          onChanged={() => Promise.all([load(), loadManagers()])}
          onDelete={() => remove(theatre)}
        />
      )}
    </div>
  );
}
