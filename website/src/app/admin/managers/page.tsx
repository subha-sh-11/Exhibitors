"use client";

import { useState } from "react";
import type { Contact } from "@/backend/admins";
import type { Manager } from "@/backend/managers";
import type { TheatreInfo } from "@/backend/theatres";
import { api, messageOf, useApi } from "@/frontend/common/api";
import RowGroups, { Chevron, rowGrid } from "@/frontend/common/RowGroups";
import { Flag, Notice, PageHead, primary } from "@/frontend/common/ui";
import Avatar from "@/frontend/team/Avatar";
import HelpContact from "@/frontend/team/HelpContact";
import ManagerDrawer from "@/frontend/team/ManagerDrawer";
import ShareSignIn, { managerMessage } from "@/frontend/team/ShareSignIn";

const seen = (iso: string | null) =>
  iso ? new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" }) : null;
/** More than this many theatres are counted rather than named. */
const NAMED = 4;

type Share = { name: string; message: string; phone: string };

/** Managers sign in to the phone app and send their theatres' shows. */
export default function ManagersPage() {
  const { data, error, load } = useApi<{ managers: Manager[]; contact: Contact | null }>("/api/managers");
  const { data: theatreData } = useApi<{ theatres: TheatreInfo[] }>("/api/theatres");
  // A manager's id, or "new".
  const [open, setOpen] = useState<string | null>(null);
  const [share, setShare] = useState<Share | null>(null);
  // The manager just removed, while the list may not have caught up, and undoing it.
  const [removed, setRemoved] = useState<Manager | null>(null);
  const [undo, setUndo] = useState<{ busy: boolean; problem: string }>({ busy: false, problem: "" });

  const managers = (data?.managers ?? []).filter((m) => m.id !== removed?.id);
  const theatres = theatreData?.theatres ?? [];
  // Theatres that share a name, such as two called LAXMI, also say their place.
  const named = new Map<string, number>();
  for (const t of theatres) named.set(t.name, (named.get(t.name) ?? 0) + 1);
  const nameOf = new Map(theatres.map((t) => [t.id, (named.get(t.name) ?? 0) > 1 && t.centre ? `${t.name} (${t.centre})` : t.name]));
  const theatresOf = (m: Manager) => m.theatreIds.map((id) => nameOf.get(id) ?? id).sort((a, b) => a.localeCompare(b));
  const listed = (m: Manager) => {
    const names = theatresOf(m);
    return names.length > NAMED ? `${names.slice(0, NAMED).join(", ")} and ${names.length - NAMED} more` : names.join(", ");
  };
  const shareWith = (m: Manager, password = "") => {
    setOpen(null);
    setShare({ name: m.name, message: managerMessage(m, theatresOf(m), data?.contact ?? null, password), phone: m.phone });
    document.querySelector("main")?.scrollTo({ top: 0 });
  };
  const groups = [
    { label: "Can sign in", items: managers.filter((m) => m.active) },
    { label: "Switched off", items: managers.filter((m) => !m.active) },
  ].filter((g) => g.items.length);
  const manager = managers.find((m) => m.id === open) ?? null;
  const openManager = (id: string) => {
    setShare(null);
    setRemoved(null);
    setOpen(id);
  };
  const bringBack = async () => {
    if (!removed) return;
    setUndo({ busy: true, problem: "" });
    try {
      await api(`/api/managers/${removed.id}/restore`, { method: "POST" });
      await load();
      setRemoved(null);
      setUndo({ busy: false, problem: "" });
    } catch (e) {
      setUndo({ busy: false, problem: messageOf(e) });
    }
  };

  return (
    <div className="space-y-5">
      <PageHead title="Managers" actions={<button onClick={() => openManager("new")} className={primary}>+ Add manager</button>}>
        A manager uses only the phone app, and only for the theatres you give them. After each show they type how many tickets sold, and what canteen and parking
        collected. It comes to Shows for you to approve.
      </PageHead>
      {error && <Notice tone="error">{error}</Notice>}
      {removed && (
        <Notice tone={undo.problem ? "error" : "ok"}>
          {undo.problem || <>Removed {removed.name}. They can&apos;t sign in any more.</>}{" "}
          <button type="button" disabled={undo.busy} onClick={bringBack} className="font-semibold underline underline-offset-2 disabled:opacity-40">
            {undo.busy ? "Bringing back…" : undo.problem ? "Try again" : "Undo"}
          </button>
        </Notice>
      )}
      {share && <ShareSignIn key={share.message} {...share} onDone={() => setShare(null)} />}

      <RowGroups
        columns="minmax(0,1.1fr) minmax(0,2fr) minmax(0,.7fr) 56px"
        head={["Manager", "Theatres", "Last signed in"]}
        groups={groups}
        noun={["manager", "managers"]}
        empty={data ? "No managers yet. Add one, give them their theatres, and send them how to sign in." : "Loading…"}
        row={(m) => (
          <button key={m.id} type="button" onClick={() => openManager(m.id)} className={`${rowGrid} w-full border-b border-line px-5 py-3.5 text-left last:border-0 hover:bg-muted`}>
            <span className="flex min-w-0 items-center gap-3">
              <Avatar name={m.name} color={m.color} size={34} />
              <span className="min-w-0">
                <b className="block truncate text-sm font-semibold text-strong">{m.name}</b>
                <span className="block truncate text-xs tabular-nums text-faint">{[m.username, m.phone].filter(Boolean).join(" · ")}</span>
              </span>
            </span>
            <span className="text-sm text-body">
              {m.theatreIds.length ? (
                <>
                  <b className="font-semibold text-strong">{m.theatreIds.length} {m.theatreIds.length === 1 ? "theatre" : "theatres"}</b>
                  <span className="block text-xs text-faint">{listed(m)}</span>
                </>
              ) : (
                <Flag>No theatres</Flag>
              )}
            </span>
            <span className="text-sm text-body">{seen(m.lastSignIn) ?? (m.active ? <Flag>Not yet</Flag> : <span className="text-faint">Never</span>)}</span>
            <span className="hidden justify-end text-faint md:flex">
              <Chevron />
            </span>
          </button>
        )}
      />

      {data && <HelpContact contact={data.contact} onSaved={load} />}

      {open && (
        <ManagerDrawer
          key={open}
          manager={manager}
          theatres={theatres}
          onClose={() => setOpen(null)}
          onShare={shareWith}
          onSaved={async (m, password, added) => {
            await load();
            if (added || password) shareWith(m, password);
            else setOpen(null);
          }}
          onRemoved={(m) => {
            setOpen(null);
            setShare(null);
            setUndo({ busy: false, problem: "" });
            setRemoved(m);
            load();
          }}
        />
      )}
    </div>
  );
}
