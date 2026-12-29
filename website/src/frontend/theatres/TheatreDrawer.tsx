"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { Manager } from "@/backend/managers";
import type { Setup, TheatreInfo, TheatreSummary, Timing } from "@/backend/theatres";
import { api, messageOf, useApi } from "@/frontend/common/api";
import Drawer, { Panel } from "@/frontend/common/Drawer";
import { count, rs } from "@/frontend/common/format";
import PriceEditor, { bodyOf, draftOf, type PriceDraft } from "@/frontend/common/PriceEditor";
import { USUAL_MC } from "@/shared/gst";
import { VEHICLES, type VehicleKey } from "@/shared/lines";
import { REGIONS } from "@/shared/regions";
import { danger, field, Label, Notice, primary, RemoveButton, secondary } from "@/frontend/common/ui";

const FORM = "theatre-form";

/** Adds a theatre. Its prices and timings come next, in its own drawer. */
export function NewTheatreDrawer({ onClose, onSaved }: { onClose: () => void; onSaved: (t: TheatreInfo) => void }) {
  const [busy, setBusy] = useState(false);
  const [name, setName] = useState("");
  return (
    <Drawer
      label="Add theatre"
      eyebrow="New theatre"
      title={name.trim() || "Add theatre"}
      sub="Its prices and show times come next."
      onClose={onClose}
      footer={
        <>
          <button type="submit" form={FORM} disabled={busy} className={primary}>{busy ? "Saving…" : "Add theatre"}</button>
          <button type="button" onClick={onClose} className={secondary}>Cancel</button>
        </>
      }
    >
      <TheatreForm onName={setName} onBusy={setBusy} onSaved={onSaved} />
    </Drawer>
  );
}

/** One theatre: what it is, its managers, and its usual ticket prices and show times. */
export function TheatreDrawer({
  theatre,
  managers,
  startEditing = false,
  onClose,
  onChanged,
  onDelete,
}: {
  theatre: TheatreSummary;
  managers: Manager[];
  /** Opens with its name, place and screens ready to change. */
  startEditing?: boolean;
  onClose: () => void;
  /** After a change to the theatre or its managers. */
  onChanged: () => Promise<unknown>;
  onDelete: () => void;
}) {
  const path = `/api/theatres/${theatre.id}/setup`;
  const { data, setData, error } = useApi<Setup>(path);
  const [draft, setDraft] = useState<PriceDraft | null>(null);
  const [parking, setParking] = useState<Record<VehicleKey, string> | null>(null);
  const [timings, setTimings] = useState<Timing[]>([]);
  const [changed, setChanged] = useState(false);
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState(startEditing);
  const [message, setMessage] = useState<{ tone: "ok" | "error"; text: string } | null>(null);
  const [moving, setMoving] = useState(false);
  const mine = managers.filter((m) => m.theatreIds.includes(theatre.id));
  const others = managers.filter((m) => m.active && !m.theatreIds.includes(theatre.id));

  useEffect(() => {
    if (!data) return;
    setDraft(draftOf(data.prices));
    setTimings(data.timings);
    setParking(Object.fromEntries(VEHICLES.map((v) => [v.key, String(data.parking[v.key])])) as Record<VehicleKey, string>);
    setChanged(false);
  }, [data]);

  const touch = () => {
    setChanged(true);
    setMessage(null);
  };
  const editTiming = (i: number, patch: Partial<Timing>) => {
    setTimings((all) => all.map((t, j) => (j === i ? { ...t, ...patch } : t)));
    touch();
  };

  /** Gives this theatre to a manager, or takes it from them. Their other theatres stay. */
  async function setManager(m: Manager, on: boolean) {
    setMessage(null);
    setMoving(true);
    try {
      const theatreIds = on ? [...m.theatreIds, theatre.id] : m.theatreIds.filter((id) => id !== theatre.id);
      await api(`/api/managers/${m.id}`, { method: "PATCH", body: { theatreIds } });
      await onChanged();
    } catch (e) {
      setMessage({ tone: "error", text: messageOf(e) });
    } finally {
      setMoving(false);
    }
  }

  async function save() {
    if (!draft) return;
    setBusy(true);
    try {
      setData(await api<Setup>(path, { method: "PUT", body: { ...bodyOf(draft), timings, ...(parking ? { parking } : {}) } }));
      setMessage({ tone: "ok", text: "Saved. The app uses this for the next show entered here." });
      await onChanged();
    } catch (e) {
      setMessage({ tone: "error", text: messageOf(e) });
    } finally {
      setBusy(false);
    }
  }

  const close = () => {
    if (!changed || confirm("Close without saving the prices, parking rates and show times you changed?")) onClose();
  };

  return (
    <Drawer
      wide
      label={theatre.name}
      eyebrow={[theatre.region, theatre.type === "multiplex" ? "Multiplex" : "Single screen"].filter(Boolean).join(" · ")}
      title={theatre.name}
      sub={[
        [theatre.centre, theatre.district].filter(Boolean).join(", "),
        `${theatre.screens.length} ${theatre.screens.length === 1 ? "screen" : "screens"}`,
        theatre.seats ? `${count(theatre.seats)} seats` : null,
        theatre.fullHouse ? `full house ${rs(theatre.fullHouse)}` : null,
      ]
        .filter(Boolean)
        .join(" · ")}
      onClose={close}
      action={!editing && <button type="button" onClick={() => setEditing(true)} className={secondary}>Edit theatre</button>}
      footer={
        <>
          <button onClick={save} disabled={busy || !draft || (!changed && data?.savedAt !== null)} className={primary}>
            {busy ? "Saving…" : "Save changes"}
          </button>
          <button type="button" onClick={close} className={secondary}>Close</button>
          {message && <span className={`text-sm ${message.tone === "ok" ? "text-emerald-700 dark:text-emerald-400" : "text-rose-600"}`}>{message.text}</span>}
          <button type="button" onClick={onDelete} className={`${danger} ml-auto`}>Delete theatre</button>
        </>
      }
    >
      <Panel title={editing ? "Edit theatre" : "Screens"}>
        {editing ? (
          <TheatreForm
            theatre={theatre}
            onCancel={() => setEditing(false)}
            onSaved={async () => {
              await onChanged();
              setEditing(false);
            }}
          />
        ) : (
          <ul className="divide-y divide-line text-sm">
            {theatre.screens.map((s) => (
              <li key={s.id} className="flex justify-between py-1.5">
                <span className="text-strong">{s.name}</span>
                <span className="tabular-nums text-faint">{s.seats ? `${count(s.seats)} seats` : "Seats not set"}</span>
              </li>
            ))}
          </ul>
        )}
      </Panel>

      <Panel title="Managers" note="They enter its shows on the app">
        {mine.length ? (
          <ul className="divide-y divide-line text-sm">
            {mine.map((m) => (
              <li key={m.id} className="flex items-center justify-between gap-3 py-1">
                <span className="min-w-0 truncate">
                  <span className="font-medium text-strong">{m.name}</span>
                  <span className="ml-2 tabular-nums text-faint">{m.phone || m.username}</span>
                  {!m.active && <span className="ml-2 text-faint">· switched off</span>}
                </span>
                <RemoveButton label={`Take ${theatre.name} from ${m.name}`} onClick={() => !moving && setManager(m, false)} />
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-faint">No manager yet, so nobody enters its shows.</p>
        )}
        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
          {others.length > 0 && (
            <select
              aria-label="Add a manager"
              className={`${field} !w-auto min-w-56`}
              value=""
              disabled={moving}
              onChange={(e) => {
                const m = others.find((x) => x.id === e.target.value);
                if (m) setManager(m, true);
              }}
            >
              <option value="">+ Add a manager…</option>
              {others.map((m) => (
                <option key={m.id} value={m.id}>{m.phone ? `${m.name} · ${m.phone}` : m.name}</option>
              ))}
            </select>
          )}
          <Link href="/admin/managers" className="text-sm font-medium text-brand-700 hover:underline">
            {managers.length ? "Add a new manager" : "Add a manager on the Managers page"}
          </Link>
        </div>
      </Panel>

      {error ? (
        <Notice tone="error">{error}</Notice>
      ) : !data || !draft ? (
        <p className="text-sm text-faint">Loading prices…</p>
      ) : (
        <>
          <div>
            <h3 className="text-base font-semibold text-strong">Usual ticket prices</h3>
            <p className="mt-0.5 text-sm text-faint">
              {data.savedAt
                ? "Used for a movie that has no price of its own. The manager only types how many tickets sold."
                : "This is a starter list. Put in this theatre's seat classes and prices, then save. Until then, its manager can't send tickets."}
            </p>
          </div>
          <PriceEditor
            draft={draft}
            onChange={(d) => {
              setDraft(d);
              touch();
            }}
          />
          {parking && (
            <Panel title="Parking rates" note="The manager types only how many parked">
              <div className="grid max-w-md grid-cols-2 gap-3 sm:grid-cols-4">
                {VEHICLES.map((v) => (
                  <Label key={v.key} text={`${v.title} ₹`}>
                    <input
                      className={`${field} text-right`}
                      inputMode="numeric"
                      value={parking[v.key]}
                      placeholder="0"
                      onChange={(e) => {
                        setParking({ ...parking, [v.key]: e.target.value.replace(/\D/g, "") });
                        touch();
                      }}
                    />
                  </Label>
                ))}
              </div>
            </Panel>
          )}
          <Panel title="Show times" note="A normal day's shows on each screen">
            <div className="max-w-md space-y-2">
              {timings.map((t, i) => (
                <div key={i} className="grid grid-cols-[minmax(0,1fr)_128px_28px] items-center gap-2">
                  <input aria-label={`Show ${i + 1} name`} className={field} value={t.label} maxLength={40} onChange={(e) => editTiming(i, { label: e.target.value })} />
                  <input aria-label={`${t.label || `Show ${i + 1}`} start time`} type="time" className={field} value={t.time} onChange={(e) => editTiming(i, { time: e.target.value })} />
                  {timings.length > 1 && (
                    <RemoveButton
                      label={`Remove ${t.label || `show ${i + 1}`}`}
                      onClick={() => {
                        setTimings((all) => all.filter((_, j) => j !== i));
                        touch();
                      }}
                    />
                  )}
                </div>
              ))}
              <button
                type="button"
                onClick={() => {
                  setTimings((all) => [...all, { key: "", label: "", time: "" }]);
                  touch();
                }}
                className="text-sm font-medium text-brand-700 hover:underline"
              >
                Add show time
              </button>
              <p className="text-xs text-faint">Managers can add an extra show on the day.</p>
            </div>
          </Panel>
        </>
      )}
    </Drawer>
  );
}

type DraftScreen = { id: string; name: string; seats: string };
const MOST_SCREENS = 40;

/** A theatre's name, place, kind and screens. Without onCancel its buttons are the drawer's footer. */
function TheatreForm({
  theatre,
  onSaved,
  onCancel,
  onName,
  onBusy,
}: {
  theatre?: TheatreInfo;
  onSaved: (t: TheatreInfo) => void;
  onCancel?: () => void;
  onName?: (name: string) => void;
  onBusy?: (busy: boolean) => void;
}) {
  const [form, setForm] = useState({
    name: theatre?.name ?? "",
    centre: theatre?.centre ?? "",
    district: theatre?.district ?? "",
    type: theatre?.type ?? "single",
    region: theatre?.region ?? "",
    mc: String(theatre?.mc ?? USUAL_MC),
    // No longer asked for here: a screen's rent is on the Terms page, where it can differ by distributor.
    rentWeek: theatre?.rentWeek ? String(theatre.rentWeek) : "",
  });
  const [screens, setScreens] = useState<DraftScreen[]>(
    theatre?.screens.map((s) => ({ id: s.id, name: s.name, seats: s.seats ? String(s.seats) : "" })) ?? [{ id: "", name: "Screen 1", seats: "" }]
  );
  const [asked, setAsked] = useState(String(screens.length));
  // A new theatre with more than one screen starts as a multiplex until the admin picks. Some single
  // screen theatres have two or three halls (Ranjani, TBR), so the choice is theirs, and an old one keeps its own.
  const [picked, setPicked] = useState(Boolean(theatre));
  const kind = picked ? form.type : screens.length > 1 ? "multiplex" : "single";
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const set = (patch: Partial<typeof form>) => setForm((f) => ({ ...f, ...patch }));
  const editScreen = (i: number, patch: Partial<DraftScreen>) => setScreens((all) => all.map((s, j) => (j === i ? { ...s, ...patch } : s)));
  const putScreens = (next: DraftScreen[]) => {
    setScreens(next);
    setAsked(String(next.length));
  };
  /** Adds screens up to a number, or takes away from the end. A saved or filled-in screen is only taken away by its own ✕. */
  const setHowMany = (n: number) => {
    if (n < 1 || n > MOST_SCREENS) return;
    setScreens((all) => {
      const next = [...all];
      while (next.length < n) next.push({ id: "", name: `Screen ${next.length + 1}`, seats: "" });
      while (next.length > n && !next[next.length - 1].id && !next[next.length - 1].seats) next.pop();
      return next;
    });
  };
  const working = (b: boolean) => {
    setBusy(b);
    onBusy?.(b);
  };

  async function save(e: React.FormEvent) {
    e.preventDefault();
    working(true);
    setProblem("");
    try {
      const d = await api<{ theatre: TheatreInfo }>(theatre ? `/api/theatres/${theatre.id}` : "/api/theatres", {
        method: theatre ? "PATCH" : "POST",
        body: { ...form, type: kind, screens },
      });
      onSaved(d.theatre);
    } catch (err) {
      setProblem(messageOf(err));
      working(false);
    }
  }

  return (
    <form id={onCancel ? undefined : FORM} onSubmit={save} className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <Label text="Theatre name">
          <input
            className={field}
            value={form.name}
            maxLength={120}
            required
            autoFocus
            onChange={(e) => {
              set({ name: e.target.value });
              onName?.(e.target.value);
            }}
          />
        </Label>
        <Label text="Kind">
          <select
            className={field}
            value={kind}
            onChange={(e) => {
              setPicked(true);
              set({ type: e.target.value as TheatreInfo["type"] });
            }}
          >
            <option value="single">Single screen</option>
            <option value="multiplex">Multiplex</option>
          </select>
        </Label>
        <Label text="Region">
          <select className={field} value={form.region} required onChange={(e) => set({ region: e.target.value })}>
            <option value="" disabled>Choose a region</option>
            {REGIONS.map((r) => (
              <option key={r}>{r}</option>
            ))}
          </select>
        </Label>
        <Label text="How many screens?">
          <input
            className={field}
            value={asked}
            inputMode="numeric"
            onChange={(e) => {
              const typed = e.target.value.replace(/\D/g, "").slice(0, 2);
              setAsked(typed);
              setHowMany(Number(typed));
            }}
            onBlur={() => setAsked(String(screens.length))}
          />
        </Label>
        <Label text="Place">
          <input className={field} value={form.centre} maxLength={80} required onChange={(e) => set({ centre: e.target.value })} />
        </Label>
        <Label text="District">
          <input className={field} value={form.district} maxLength={80} onChange={(e) => set({ district: e.target.value })} />
        </Label>
        <Label text="Maintenance charge in each ticket ₹">
          <input className={field} value={form.mc} inputMode="decimal" onChange={(e) => set({ mc: e.target.value.replace(/[^\d.]/g, "") })} />
        </Label>
      </div>
      <div className="max-w-md space-y-2">
        <div className="grid grid-cols-[minmax(0,1fr)_96px_28px] gap-2 text-xs font-medium text-faint">
          <span>Screen</span>
          <span>Seats</span>
        </div>
        {screens.map((s, i) => (
          <div key={i} className="grid grid-cols-[minmax(0,1fr)_96px_28px] items-center gap-2">
            <input aria-label={`Screen ${i + 1} name`} className={field} value={s.name} maxLength={60} onChange={(e) => editScreen(i, { name: e.target.value })} />
            <input
              aria-label={`Screen ${i + 1} seats`}
              className={`${field} text-right`}
              inputMode="numeric"
              value={s.seats}
              onChange={(e) => editScreen(i, { seats: e.target.value.replace(/\D/g, "") })}
            />
            {screens.length > 1 && <RemoveButton label={`Remove ${s.name || `screen ${i + 1}`}`} onClick={() => putScreens(screens.filter((_, j) => j !== i))} />}
          </div>
        ))}
        <button
          type="button"
          onClick={() => putScreens([...screens, { id: "", name: `Screen ${screens.length + 1}`, seats: "" }])}
          className="text-sm font-medium text-brand-700 hover:underline"
        >
          Add screen
        </button>
      </div>
      {problem && <Notice tone="error">{problem}</Notice>}
      {onCancel && (
        <div className="flex gap-2">
          <button type="submit" disabled={busy} className={primary}>{busy ? "Saving…" : "Save theatre"}</button>
          <button type="button" onClick={onCancel} className={secondary}>Cancel</button>
        </div>
      )}
    </form>
  );
}
