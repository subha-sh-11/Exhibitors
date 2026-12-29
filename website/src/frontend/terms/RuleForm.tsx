"use client";

import { useMemo, useState } from "react";
import type { RuleInfo, TermsPage } from "@/backend/sharing/store";
import { api, messageOf } from "@/frontend/common/api";
import Drawer, { Panel } from "@/frontend/common/Drawer";
import { danger, field, Label, Notice, primary, RemoveButton, secondary } from "@/frontend/common/ui";
import { MOST_WEEKS, readRule, sentenceOf, tidy, USUAL_BLOCK, type Outcome, type Rule } from "@/shared/terms";
import { namesOf } from "./names";

// Most terms are one of two kinds: a % for each week, or a rent for a block of shows. The form asks
// which, and then only for that kind's numbers. "Something else" opens every part of a rule: how its
// shows are counted, a check, and what the distributor gets. The sentence at the bottom is the rule as it will read.

type Kind = "weekly" | "rent" | "other";
const KINDS: [Kind, string, string][] = [
  ["weekly", "A % each week", "The distributor gets a share of the net, week by week."],
  ["rent", "On rent", "The distributor gets the rent when the collection is enough, and a % when it isn't."],
  ["other", "Something else", "Points on top, by hand, or another check."],
];

type OutcomeDraft = { kind: Outcome["kind"]; weekly: string[]; points: string };
type Draft = {
  kind: Kind;
  name: string;
  where: "all" | "multiplex" | "single" | "named";
  theatreIds: string[];
  from: "any" | "national" | "named";
  distributorIds: string[];
  language: Rule["scope"]["language"];
  movie: Rule["scope"]["movie"] | "one";
  movieId: string;
  by: "week" | "shows";
  size: string;
  check: Rule["check"]["kind"];
  times: string;
  then: OutcomeDraft;
  otherwise: OutcomeDraft;
  startsOn: string;
  endsOn: string;
};

const outcomeDraft = (o: Outcome | null | undefined): OutcomeDraft => ({
  kind: o?.kind ?? "percent",
  weekly: o?.kind === "percent" && o.weekly.length ? o.weekly.map(tidy) : [""],
  points: o?.kind === "points" ? tidy(o.points) : "",
});
const outcomeOf = (d: OutcomeDraft): Outcome =>
  d.kind === "percent" ? { kind: "percent", weekly: d.weekly.filter((w) => w.trim()).map(Number) } : d.kind === "points" ? { kind: "points", points: Number(d.points) } : { kind: d.kind };

function draftOf(saved: RuleInfo | undefined, copy: boolean, today: string): Draft {
  const r = saved?.rule;
  const s = r?.scope;
  const kind: Kind = !r
    ? "weekly"
    : r.period.by === "week" && r.check.kind === "none" && r.then.kind === "percent"
      ? "weekly"
      : r.period.by === "shows" && r.check.kind === "rent" && r.then.kind === "rent" && r.otherwise?.kind === "percent"
        ? "rent"
        : "other";
  return {
    kind,
    name: saved ? (copy ? `${saved.name} (copy)` : saved.name) : "",
    where: s?.theatreIds.length ? "named" : s?.kind === "multiplex" || s?.kind === "single" ? s.kind : "all",
    theatreIds: s?.theatreIds ?? [],
    from: s?.distributorIds.length ? "named" : s?.national ? "national" : "any",
    distributorIds: s?.distributorIds ?? [],
    language: s?.language ?? "any",
    movie: s?.movieId ? "one" : (s?.movie ?? "any"),
    movieId: s?.movieId ?? "",
    by: r?.period.by ?? "week",
    size: String(r?.period.by === "shows" ? r.period.size : USUAL_BLOCK),
    check: r?.check.kind ?? "none",
    times: r?.check.kind === "rent" ? tidy(r.check.times) : "2",
    then: outcomeDraft(r?.then),
    otherwise: outcomeDraft(r?.otherwise),
    startsOn: saved && !copy ? saved.startsOn : today,
    endsOn: saved && !copy ? (saved.endsOn ?? "") : "",
  };
}

const ruleOf = (d: Draft) => ({
  scope: {
    theatreIds: d.where === "named" ? d.theatreIds : [],
    kind: d.where === "multiplex" || d.where === "single" ? d.where : "any",
    distributorIds: d.from === "named" ? d.distributorIds : [],
    national: d.from === "national",
    language: d.language,
    movie: d.movie === "one" ? "any" : d.movie,
    movieId: d.movie === "one" ? d.movieId : null,
  },
  period: d.by === "shows" ? { by: "shows", size: Number(d.size) } : { by: "week" },
  check: d.check === "rent" ? { kind: "rent", times: Number(d.times) } : { kind: d.check },
  then: outcomeOf(d.then),
  otherwise: d.check !== "none" && d.then.kind !== "points" ? outcomeOf(d.otherwise) : null,
});

const numberOnly = (v: string, signed = false) => v.replace(signed ? /[^\d.-]/g : /[^\d.]/g, "").slice(0, 6);
const radio = "flex cursor-pointer items-center gap-2 text-sm text-body";

/** What picking a kind sets, so its few boxes are all that's left to fill in. */
function ofKind(d: Draft, kind: Kind): Draft {
  if (kind === "weekly") return { ...d, kind, by: "week", check: "none", then: { ...d.then, kind: "percent" } };
  if (kind === "rent")
    return { ...d, kind, by: "shows", check: "rent", then: { ...d.then, kind: "rent" }, otherwise: { ...d.otherwise, kind: "percent" }, where: d.where === "all" ? "single" : d.where };
  return { ...d, kind };
}

/** A % box for each week or block. */
function PercentBoxes({ value, onChange, unit }: { value: OutcomeDraft; onChange: (v: OutcomeDraft) => void; unit: string }) {
  return (
    <div>
      <div className="flex flex-wrap items-end gap-2">
        {value.weekly.map((w, i) => (
          <label key={i} className="w-[72px]">
            <span className="mb-1 block text-xs font-medium text-faint">{unit} {i + 1}{i === value.weekly.length - 1 && i > 0 ? " on" : ""}</span>
            <span className="relative block">
              <input
                className={`${field} pr-6 text-right tabular-nums`}
                inputMode="decimal"
                aria-label={`${unit} ${i + 1} %`}
                value={w}
                onChange={(e) => onChange({ ...value, weekly: value.weekly.map((x, j) => (j === i ? numberOnly(e.target.value) : x)) })}
              />
              <span className="pointer-events-none absolute inset-y-0 right-2 flex items-center text-sm text-faint">%</span>
            </span>
          </label>
        ))}
        {value.weekly.length < MOST_WEEKS && (
          <button type="button" onClick={() => onChange({ ...value, weekly: [...value.weekly, ""] })} className={`${secondary} !px-2.5`}>+ {unit}</button>
        )}
        {value.weekly.length > 1 && <RemoveButton label={`Remove the last ${unit.toLowerCase()}`} onClick={() => onChange({ ...value, weekly: value.weekly.slice(0, -1) })} />}
      </div>
      <p className="mt-1.5 text-xs text-faint">The last % carries on for every {unit.toLowerCase()} after it. One % alone is a flat rate.</p>
    </div>
  );
}

/** What the distributor gets: one of four kinds, with its numbers. */
function OutcomeBox({ value, onChange, unit, withPoints }: { value: OutcomeDraft; onChange: (v: OutcomeDraft) => void; unit: string; withPoints: boolean }) {
  return (
    <div className="space-y-3">
      <select className={field} value={value.kind} onChange={(e) => onChange({ ...value, kind: e.target.value as Outcome["kind"] })}>
        <option value="percent">A % of the net</option>
        <option value="rent">The screen&rsquo;s rent, and the theatre keeps the rest</option>
        {withPoints && <option value="points">Points added on top of their usual %</option>}
        <option value="byHand">The office works it out by hand</option>
      </select>
      {value.kind === "percent" && <PercentBoxes value={value} onChange={onChange} unit={unit} />}
      {value.kind === "points" && (
        <label className="block w-40">
          <span className="mb-1 block text-xs font-medium text-faint">Points to add, such as 2.5</span>
          <input className={`${field} text-right tabular-nums`} inputMode="decimal" value={value.points} onChange={(e) => onChange({ ...value, points: numberOnly(e.target.value, true) })} />
        </label>
      )}
    </div>
  );
}

/** A list to tick from, with a search box when it's long. */
function TickList({ items, chosen, onChange, label }: { items: { id: string; name: string; hint?: string }[]; chosen: string[]; onChange: (ids: string[]) => void; label: string }) {
  const [words, setWords] = useState("");
  // The ones ticked when the list opened come first, so a rule's own theatres are in view.
  const [first] = useState(() => new Set(chosen));
  const shown = items
    .filter((i) => !words || `${i.name} ${i.hint ?? ""}`.toLowerCase().includes(words.toLowerCase()))
    .sort((a, b) => Number(first.has(b.id)) - Number(first.has(a.id)));
  const toggle = (id: string) => onChange(chosen.includes(id) ? chosen.filter((c) => c !== id) : [...chosen, id]);
  return (
    <div className="rounded-md border border-line bg-muted p-2">
      {items.length > 8 && <input className={`${field} mb-2`} placeholder={`Search ${label}`} aria-label={`Search ${label}`} value={words} onChange={(e) => setWords(e.target.value)} />}
      <div className="grid max-h-52 gap-x-3 gap-y-1 overflow-y-auto sm:grid-cols-2">
        {shown.map((i) => (
          <label key={i.id} className="flex cursor-pointer items-start gap-2 rounded px-1.5 py-1 text-sm text-body hover:bg-brand-50">
            <input type="checkbox" className="mt-0.5 accent-brand-600" checked={chosen.includes(i.id)} onChange={() => toggle(i.id)} />
            <span>
              {i.name}
              {i.hint && <span className="text-faint"> · {i.hint}</span>}
            </span>
          </label>
        ))}
        {!shown.length && <p className="px-1.5 py-1 text-sm text-faint">Nothing matches.</p>}
      </div>
      <p className="mt-1.5 px-1.5 text-xs text-faint">{chosen.length} chosen</p>
    </div>
  );
}

export default function RuleForm({
  data,
  rule,
  copy = false,
  onCopy,
  onClose,
  onSaved,
}: {
  data: TermsPage;
  rule?: RuleInfo;
  copy?: boolean;
  /** Start a copy of the rule being changed. */
  onCopy: () => void;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [d, setD] = useState<Draft>(() => draftOf(rule, copy, data.today));
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const set = (patch: Partial<Draft>) => setD((old) => ({ ...old, ...patch }));
  const names = useMemo(() => namesOf(data), [data]);
  const editing = rule && !copy;

  const read = readRule(ruleOf(d));
  const unit = d.by === "week" ? "Week" : "Block";
  const hole =
    (d.where === "named" && !d.theatreIds.length && "Tick at least one theatre.") ||
    (d.from === "named" && !d.distributorIds.length && "Tick at least one distributor.") ||
    (d.movie === "one" && !d.movieId && "Choose the movie.") ||
    (!read.ok && read.error) ||
    "";

  async function save() {
    setBusy(true);
    setProblem("");
    try {
      const body = { name: d.name, rule: ruleOf(d), startsOn: d.startsOn, endsOn: d.endsOn || null };
      await api(editing ? `/api/terms/rules/${rule.id}` : "/api/terms/rules", { method: editing ? "PATCH" : "POST", body });
      onSaved();
    } catch (e) {
      setProblem(messageOf(e));
      setBusy(false);
    }
  }
  async function remove() {
    if (!rule || !confirm(`Delete "${rule.name}"?\n\nShows worked out with it will no longer have it. To change terms from a date, set "Until" under Dates instead.`)) return;
    setBusy(true);
    try {
      await api(`/api/terms/rules/${rule.id}`, { method: "DELETE" });
      onSaved();
    } catch (e) {
      setProblem(messageOf(e));
      setBusy(false);
    }
  }
  // The less common choices stay folded away until one of them is in use.
  const narrowed = d.from !== "any" || d.movie !== "any" || d.language !== "any";

  return (
    <Drawer
      label={editing ? "Change terms" : "Add terms"}
      eyebrow="Terms with distributors"
      title={editing ? rule.name : copy ? "A copy to change" : "Add terms"}
      wide
      onClose={onClose}
      footer={
        <>
          <button onClick={save} disabled={busy || !d.name.trim() || !!hole} className={primary}>{busy ? "Saving…" : editing ? "Save" : "Add"}</button>
          <button onClick={onClose} className={secondary}>Cancel</button>
          {editing && (
            <>
              <button onClick={onCopy} disabled={busy} className={`${secondary} ml-auto`}>Make a copy</button>
              <button onClick={remove} disabled={busy} className={danger}>Delete</button>
            </>
          )}
        </>
      }
    >
      <div className="grid gap-2 sm:grid-cols-3">
        {KINDS.map(([kind, title, about]) => (
          <button
            key={kind}
            type="button"
            aria-pressed={d.kind === kind}
            onClick={() => setD((old) => ofKind(old, kind))}
            className={`rounded-lg border p-3 text-left transition ${
              d.kind === kind ? "border-brand-600 bg-brand-50 ring-1 ring-brand-600" : "border-line bg-surface hover:border-brand-300 hover:bg-brand-50"
            }`}
          >
            <span className={`block text-sm font-semibold ${d.kind === kind ? "text-brand-700" : "text-strong"}`}>{title}</span>
            <span className="mt-0.5 block text-xs leading-snug text-faint">{about}</span>
          </button>
        ))}
      </div>

      <Label text="Name, such as Kurnool, Telugu movies">
        <input className={field} value={d.name} maxLength={120} autoFocus={!rule} onChange={(e) => set({ name: e.target.value })} />
      </Label>

      <Panel title="Which theatres?">
        <div className="space-y-4">
          <div className="space-y-2">
            <div className="flex flex-wrap gap-x-5 gap-y-2">
              {(
                [
                  ["all", "Every theatre"],
                  ["multiplex", "Every multiplex"],
                  ["single", "Every single screen"],
                  ["named", "These theatres"],
                ] as const
              ).map(([key, text]) => (
                <label key={key} className={radio}>
                  <input type="radio" name="where" className="accent-brand-600" checked={d.where === key} onChange={() => set({ where: key })} />
                  {text}
                </label>
              ))}
            </div>
            {d.where === "named" && (
              <TickList
                label="theatres"
                chosen={d.theatreIds}
                onChange={(theatreIds) => set({ theatreIds })}
                items={data.theatres.map((t) => ({ id: t.id, name: t.name, hint: `${t.centre}${t.type === "multiplex" ? ", multiplex" : ""}` }))}
              />
            )}
          </div>
          <details open={narrowed || undefined} className="group">
            <summary className="cursor-pointer text-sm font-medium text-brand-700">Only for some distributors, movies or languages</summary>
            <div className="mt-3 space-y-4">
          <div className="space-y-2">
            <p className="text-xs font-medium text-faint">Distributor</p>
            <div className="flex flex-wrap gap-x-5 gap-y-2">
              {(
                [
                  ["any", "Any distributor"],
                  ["national", "A national distributor"],
                  ["named", "These distributors"],
                ] as const
              ).map(([key, text]) => (
                <label key={key} className={radio}>
                  <input type="radio" name="from" className="accent-brand-600" checked={d.from === key} onChange={() => set({ from: key })} />
                  {text}
                </label>
              ))}
            </div>
            {d.from === "named" && (
              <TickList label="distributors" chosen={d.distributorIds} onChange={(distributorIds) => set({ distributorIds })} items={data.distributors.map((x) => ({ id: x.id, name: x.name }))} />
            )}
            {d.from === "national" && <p className="text-xs text-faint">A distributor is marked as national on the Distributors page.</p>}
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Label text="Movies">
              <select className={field} value={d.movie} onChange={(e) => set({ movie: e.target.value as Draft["movie"] })}>
                <option value="any">Any movie</option>
                <option value="new">New movies only</option>
                <option value="rerelease">Re-releases</option>
                <option value="dubbed">Dubbed movies</option>
                <option value="one">One movie only</option>
              </select>
            </Label>
            {d.movie === "one" ? (
              <Label text="Which movie">
                <select className={field} value={d.movieId} onChange={(e) => set({ movieId: e.target.value })}>
                  <option value="">Choose a movie</option>
                  {data.movies.map((m) => (
                    <option key={m.id} value={m.id}>{m.name}</option>
                  ))}
                </select>
              </Label>
            ) : (
              <Label text="Language">
                <select className={field} value={d.language} onChange={(e) => set({ language: e.target.value as Draft["language"] })}>
                  <option value="any">Any language</option>
                  <option value="telugu">Telugu</option>
                  <option value="other">Hindi, English and others</option>
                </select>
              </Label>
            )}
          </div>
            </div>
          </details>
        </div>
      </Panel>

      {d.kind === "weekly" && (
        <Panel title="The distributor's % of the net">
          <PercentBoxes value={d.then} onChange={(then) => set({ then })} unit="Week" />
        </Panel>
      )}

      {d.kind === "rent" && (
        <Panel title="The rent deal">
          <div className="space-y-4">
            <p className="text-sm leading-[2.75rem] text-body">
              For every{" "}
              <input className={`${field} mx-1 !inline-block !w-16 text-right`} inputMode="numeric" aria-label="Shows in a block" value={d.size} onChange={(e) => set({ size: e.target.value.replace(/\D/g, "").slice(0, 3) })} />
{" "}
              shows, if the net is at least{" "}
              <input className={`${field} mx-1 !inline-block !w-16 text-right`} inputMode="decimal" aria-label="Times the rent" value={d.times} onChange={(e) => set({ times: numberOnly(e.target.value) })} />
{" "}
              × the rent, the distributor gets the rent and the theatre keeps the rest.
            </p>
            <div>
              <p className="mb-2 text-sm text-body">If the net is less than that, the distributor gets this % of it:</p>
              <PercentBoxes value={d.otherwise} onChange={(otherwise) => set({ otherwise })} unit="Block" />
            </div>
            <p className="text-xs text-faint">Each screen&rsquo;s rent is typed on the Rents tab.</p>
          </div>
        </Panel>
      )}

      {d.kind === "other" && (
        <>
      <Panel title="How are its shows counted?">
        <div className="space-y-2">
          <label className={radio}>
            <input type="radio" name="by" className="accent-brand-600" checked={d.by === "week"} onChange={() => set({ by: "week" })} />
            By week: seven days from the movie&rsquo;s release date
          </label>
          <label className={radio}>
            <input type="radio" name="by" className="accent-brand-600" checked={d.by === "shows"} onChange={() => set({ by: "shows" })} />
            In blocks of
            <input className={`${field} !w-20 text-right`} inputMode="numeric" aria-label="Shows in a block" value={d.size} disabled={d.by !== "shows"} onChange={(e) => set({ size: e.target.value.replace(/\D/g, "").slice(0, 3) })} />
            shows at a screen, from the movie&rsquo;s first show there
          </label>
        </div>
      </Panel>

      <Panel title="Is there a check?" note="A check gives one answer when it passes and another when it doesn't.">
        <div className="space-y-2">
          <label className={radio}>
            <input type="radio" name="check" className="accent-brand-600" checked={d.check === "none"} onChange={() => set({ check: "none" })} />
            No check
          </label>
          <label className={radio}>
            <input type="radio" name="check" className="accent-brand-600" checked={d.check === "rent"} onChange={() => set({ check: "rent", then: d.check === "none" ? { ...d.then, kind: "rent" } : d.then })} />
            The net of the {d.by === "week" ? "week" : "block"} is at least
            <input className={`${field} !w-20 text-right`} inputMode="decimal" aria-label="Times the rent" value={d.times} disabled={d.check !== "rent"} onChange={(e) => set({ times: numberOnly(e.target.value) })} />
            × the screen&rsquo;s rent
          </label>
          <label className={radio}>
            <input type="radio" name="check" className="accent-brand-600" checked={d.check === "national"} onChange={() => set({ check: "national" })} />
            The movie&rsquo;s India collection has passed the mark (ticked on the movie)
          </label>
        </div>
      </Panel>

      <Panel title={d.check === "none" ? "What does the distributor get?" : "What does the distributor get when the check passes?"}>
        <OutcomeBox value={d.then} onChange={(then) => set({ then })} unit={unit} withPoints />
      </Panel>
      {d.check !== "none" && d.then.kind !== "points" && (
        <Panel title="And when it doesn't pass?">
          <OutcomeBox value={d.otherwise} onChange={(otherwise) => set({ otherwise })} unit={unit} withPoints={false} />
        </Panel>
      )}
        </>
      )}

      <details open={!!d.endsOn || undefined} className="rounded-lg border border-line bg-surface p-4">
        <summary className="cursor-pointer text-sm font-semibold text-strong">
          Dates <span className="font-normal text-faint">· {editing && rule.startsOn < "2021-01-01" ? "from the start" : `from ${d.startsOn.split("-").reverse().join("-")}`}{d.endsOn ? "" : ", carries on"}</span>
        </summary>
        <p className="mt-2 text-xs text-faint">When terms change from a date: fill in Until here, then make a copy that starts the next day. Earlier shows keep these terms.</p>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <Label text="Used for shows from">
            <input type="date" className={field} value={d.startsOn} onChange={(e) => set({ startsOn: e.target.value })} />
          </Label>
          <Label text="Until (leave empty to carry on)">
            <input type="date" className={field} value={d.endsOn} min={d.startsOn} onChange={(e) => set({ endsOn: e.target.value })} />
          </Label>
        </div>
      </details>

      <div className="rounded-lg border border-brand-100 border-l-4 border-l-brand-600 bg-brand-50 px-4 py-3">
        <p className="text-xs font-semibold uppercase tracking-wider text-brand-700">In words</p>
        <p className="mt-1 text-sm leading-relaxed text-strong">{hole || !read.ok ? hole : sentenceOf(read.value, names)}</p>
      </div>
      {problem && <Notice tone="error">{problem}</Notice>}
    </Drawer>
  );
}
