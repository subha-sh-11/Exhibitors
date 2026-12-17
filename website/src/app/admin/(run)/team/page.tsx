"use client";

import { use, useEffect, useState, type ReactNode } from "react";
import type { Contact, Person } from "@/backend/people";
import type { Rep } from "@/backend/reps";
import type { TheatreInfo } from "@/backend/theatres";
import { api, messageOf, useApi } from "@/frontend/common/api";
import { useCan, useWho } from "@/frontend/common/OfficeRole";
import { card, danger, field, Label, Notice, PageHead, primary, secondary } from "@/frontend/common/ui";
import PersonForm, { newPassword, RolePicker } from "@/frontend/team/PersonForm";
import RepAvatar from "@/frontend/team/RepAvatar";
import RepForm from "@/frontend/team/RepForm";
import RoleGuide from "@/frontend/team/RoleGuide";
import ShareSignIn, { officeMessage, repMessage } from "@/frontend/team/ShareSignIn";
import { ROLES, type AnyRole } from "@/shared/roles";

const seen = (iso: string | null) =>
  iso ? `Last signed in ${new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" })}` : "Hasn't signed in yet";
const amber = "text-amber-700 dark:text-amber-300";
const ADDABLE: AnyRole[] = ["rep", "manager", "accountant", "viewer", "admin"];

type Share = { name: string; message: string; phone?: string };

/** ?add=rep opens the form for a new representative. */
export default function TeamPage({ searchParams }: { searchParams: Promise<{ add?: string }> }) {
  const asked = use(searchParams);
  const me = useWho();
  const decides = useCan("team");
  const { data, error, load } = useApi<{ reps: Rep[]; contact: Contact | null }>("/api/reps");
  const { data: theatreData } = useApi<{ theatres: TheatreInfo[] }>("/api/theatres");
  const { data: office, error: officeError, load: loadOffice } = useApi<{ people: Person[] }>(decides ? "/api/users" : null);
  const [adding, setAdding] = useState(asked.add === "rep");
  // A manager adds only representatives, so there's nothing to choose.
  const [role, setRole] = useState<AnyRole | null>(asked.add === "rep" || !decides ? "rep" : null);
  const [editing, setEditing] = useState("");
  const [share, setShare] = useState<Share | null>(null);
  const [problem, setProblem] = useState("");

  const reps = data?.reps ?? [];
  const theatres = theatreData?.theatres ?? [];
  const contact = data?.contact ?? null;
  const nameOf = new Map(theatres.map((t) => [t.id, t.name]));
  const theatresOf = (r: Rep) => r.theatreIds.map((id) => nameOf.get(id) ?? id);

  async function act(work: () => Promise<unknown>) {
    setProblem("");
    try {
      await work();
    } catch (e) {
      setProblem(messageOf(e));
    }
  }
  const close = () => {
    setAdding(false);
    setEditing("");
    setRole(decides ? null : "rep");
  };
  const shareRep = (r: Rep, password = "") => {
    close();
    setShare({ name: r.name, message: repMessage(r, theatresOf(r), contact, password), phone: r.phone });
    document.querySelector("main")?.scrollTo({ top: 0 });
  };
  const sharePerson = (p: Person, password: string) => {
    close();
    setShare({ name: p.name || p.email, message: officeMessage(p, password) });
    document.querySelector("main")?.scrollTo({ top: 0 });
  };

  return (
    <div className="space-y-6">
      <PageHead
        title="Team"
        actions={!adding && <button onClick={() => { setShare(null); setEditing(""); setAdding(true); }} className={primary}>{decides ? "Add someone" : "Add representative"}</button>}
      >
        {decides ? "Everyone who uses Cine Exhibitors, and what each of them does." : "The representatives who send you shows from the theatres."}
      </PageHead>
      {(error || officeError || problem) && <Notice tone="error">{error || officeError || problem}</Notice>}
      {share && <ShareSignIn key={share.message} {...share} onDone={() => setShare(null)} />}

      {adding && (
        <div className={`${card} space-y-5 p-5`}>
          {decides && <RolePicker value={role} roles={ADDABLE} onChange={setRole} />}
          {role === "rep" ? (
            <RepForm theatres={theatres} reps={reps} onCancel={close} onSaved={(r, password) => { load(); shareRep(r, password); }} />
          ) : role ? (
            <PersonForm role={role} onCancel={close} onSaved={(p, password) => { loadOffice(); sharePerson(p, password); }} />
          ) : (
            <button onClick={close} className={secondary}>Cancel</button>
          )}
        </div>
      )}

      <section className="space-y-2">
        <h3 className="text-base font-semibold text-strong">At the theatres</h3>
        <ul className="space-y-2">
          {reps.length === 0 && (
            <li className={`${card} px-4 py-6 text-sm text-faint`}>{data ? "No representatives yet. Add one for each theatre, so its shows reach you." : "Loading…"}</li>
          )}
          {reps.map((r) =>
            editing === r.id ? (
              <li key={r.id} className={`${card} p-4`}>
                <RepForm rep={r} theatres={theatres} reps={reps} onCancel={close} onSaved={(saved, password) => { close(); load(); if (password) shareRep(saved, password); }} />
              </li>
            ) : (
              <Line key={r.id} avatar={<RepAvatar name={r.name} color={r.color} size={38} />} name={r.name} tag={r.active ? ROLES.rep.name : "Switched off"}>
                <p className={`text-sm ${r.theatreIds.length ? "text-body" : amber}`}>{r.theatreIds.length ? theatresOf(r).join(", ") : "No theatres yet, so they can't send shows"}</p>
                <p className="text-sm text-faint">
                  {[r.username, r.phone, r.region].filter(Boolean).join(", ")}. <span className={r.active && !r.lastSignIn ? amber : ""}>{seen(r.lastSignIn)}</span>
                </p>
                <Buttons>
                  {r.active && <button onClick={() => shareRep(r)} className={secondary}>How to sign in</button>}
                  <button onClick={() => { close(); setShare(null); setEditing(r.id); }} className={secondary}>Edit</button>
                  <button onClick={() => act(async () => { await api(`/api/reps/${r.id}`, { method: "PATCH", body: { active: !r.active } }); await load(); })} className={secondary}>
                    {r.active ? "Switch off" : "Switch on"}
                  </button>
                  {!r.active && (
                    <button
                      onClick={() => confirm(`Delete ${r.name}? Shows they entered stay.`) && act(async () => { await api(`/api/reps/${r.id}`, { method: "DELETE" }); await load(); })}
                      className={danger}
                    >
                      Delete
                    </button>
                  )}
                </Buttons>
              </Line>
            )
          )}
        </ul>
        {data && <OfficeContact contact={contact} onSaved={load} />}
      </section>

      {decides && (
        <section className="space-y-2">
          <h3 className="text-base font-semibold text-strong">At the office</h3>
          <ul className="space-y-2">
            {(office?.people ?? []).map((p) =>
              editing === p.id ? (
                <li key={p.id} className={`${card} p-4`}>
                  <PersonForm person={p} self={p.email === me.email} onCancel={close} onSaved={() => { close(); loadOffice(); }} />
                </li>
              ) : (
                <Line key={p.id} avatar={<RepAvatar name={p.name || p.email} color="#64748b" size={38} />} name={p.name || p.email} tag={ROLES[p.role].name}>
                  <p className="text-sm text-body">{ROLES[p.role].job}</p>
                  <p className="text-sm text-faint">
                    {[p.email, p.phone].filter(Boolean).join(", ")}. <span className={p.lastSignIn ? "" : amber}>{seen(p.lastSignIn)}</span>
                  </p>
                  <Buttons>
                    <button onClick={() => { close(); setShare(null); setEditing(p.id); }} className={secondary}>{p.email === me.email ? "Edit" : "Edit or change role"}</button>
                    {p.email !== me.email && (
                      <>
                        <button
                          onClick={() =>
                            confirm(`Set a new password for ${p.name || p.email}? They'll be signed out until they use it.`) &&
                            act(async () => {
                              const password = newPassword();
                              await api("/api/users", { method: "PATCH", body: { id: p.id, password } });
                              sharePerson(p, password);
                            })
                          }
                          className={secondary}
                        >
                          New password
                        </button>
                        <button
                          onClick={() =>
                            confirm(`Remove ${p.name || p.email}? They can't sign in any more. What they did stays on record.`) &&
                            act(async () => { await api(`/api/users?id=${encodeURIComponent(p.id)}`, { method: "DELETE" }); await loadOffice(); })
                          }
                          className={danger}
                        >
                          Remove
                        </button>
                      </>
                    )}
                  </Buttons>
                </Line>
              )
            )}
            {office?.people.length === 0 && (
              <li className={`${card} px-4 py-6 text-sm text-faint`}>
                Only you, the owner, can sign in to the website. Add a manager or an accountant when you want to hand over part of the work.
              </li>
            )}
          </ul>
        </section>
      )}

      <RoleGuide />
    </div>
  );
}

function Line({ avatar, name, tag, children }: { avatar: ReactNode; name: string; tag: string; children: ReactNode }) {
  return (
    <li className={`${card} flex gap-3 px-4 py-3`}>
      {avatar}
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium text-strong">
          {name} <span className="ml-1 rounded bg-chip px-2 py-0.5 text-xs font-medium text-faint">{tag}</span>
        </p>
        {children}
      </div>
    </li>
  );
}
const Buttons = ({ children }: { children: ReactNode }) => <div className="mt-2 flex flex-wrap gap-2">{children}</div>;

/** The number on every representative's app, for when they're stuck. */
function OfficeContact({ contact, onSaved }: { contact: Contact | null; onSaved: () => void }) {
  const [form, setForm] = useState({ name: "", phone: "" });
  const [state, setState] = useState<{ tone: "ok" | "error"; text: string } | null>(null);
  useEffect(() => setForm({ name: contact?.name ?? "", phone: contact?.phone ?? "" }), [contact?.name, contact?.phone]);
  const same = form.name === (contact?.name ?? "") && form.phone === (contact?.phone ?? "");

  async function save(e: React.FormEvent) {
    e.preventDefault();
    try {
      await api("/api/reps/contact", { method: "PUT", body: form });
      setState({ tone: "ok", text: "Saved. It's in every representative's app." });
      onSaved();
    } catch (err) {
      setState({ tone: "error", text: messageOf(err) });
    }
  }

  return (
    <form id="contact" onSubmit={save} className={`${card} space-y-3 px-4 py-3`}>
      <div>
        <p className="text-sm font-medium text-strong">Who representatives call for help</p>
        <p className="text-sm text-faint">Their app shows this name and number, with a button to call.</p>
      </div>
      <div className="flex flex-wrap items-end gap-3">
        <Label text="Name">
          <input className={field} value={form.name} maxLength={80} onChange={(e) => { setState(null); setForm({ ...form, name: e.target.value }); }} />
        </Label>
        <Label text="Phone number">
          <input type="tel" className={field} value={form.phone} maxLength={30} required onChange={(e) => { setState(null); setForm({ ...form, phone: e.target.value }); }} />
        </Label>
        <button type="submit" disabled={same} className={secondary}>Save</button>
      </div>
      {state && <Notice tone={state.tone}>{state.text}</Notice>}
    </form>
  );
}
