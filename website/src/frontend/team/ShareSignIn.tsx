"use client";

import { useRef, useState } from "react";
import type { Contact, Person } from "@/backend/people";
import type { Rep } from "@/backend/reps";
import { card, Notice, primary, secondary } from "@/frontend/common/ui";
import { ROLES } from "@/shared/roles";

const callUs = (c: Contact | null) => (c ? `\n\nQuestions? Call ${c.name || "the office"} on ${c.phone}.` : "");

export const repMessage = (rep: Rep, theatres: string[], contact: Contact | null, password = "") =>
  `Hello ${rep.name}, you can now send your shows on Cine Exhibitors.` +
  (theatres.length ? `\n\nYour theatres: ${theatres.join(", ")}` : "") +
  `\n\n1. Open the Cine Exhibitors app on your phone.` +
  (rep.username
    ? `\n2. Tap "Use a password".\n3. Username: ${rep.username}\nPassword: ${password || "the one the office gave you"}`
    : `\n2. Sign in with this number: ${rep.phone}\n3. Type the 6-digit code.`) +
  `\n4. When a show ends, tap it, choose the movie, and enter what sold. Then send it to the office.` +
  callUs(contact);

/** Past this many theatres, the message names a few and the app lists the rest. */
const NAMED_IN_MESSAGE = 10;

export const managerMessage = (manager: Rep, theatres: string[], contact: Contact | null) =>
  `Hello ${manager.name}, you can now enter your theatres' shows on Cine Exhibitors.` +
  (theatres.length > NAMED_IN_MESSAGE
    ? `\n\nYour ${theatres.length} theatres include ${theatres.slice(0, NAMED_IN_MESSAGE).join(", ")} and ${theatres.length - NAMED_IN_MESSAGE} more. The app lists them all.`
    : theatres.length
      ? `\n\nYour theatres: ${theatres.join(", ")}`
      : "") +
  `\n\n1. Open the Cine Exhibitors app on your phone.` +
  `\n2. Sign in with this number: ${manager.phone}\n3. Type the 6-digit code.` +
  `\n4. Tap a theatre, then a screen and a show, and enter what it sold. Send each show when it ends.` +
  callUs(contact);

export const officeMessage = (person: Person, password: string) =>
  `Hello ${person.name || "there"}, you can now sign in to Cine Exhibitors.` +
  `\n\nOpen: ${window.location.origin}/login\nEmail: ${person.email}\nPassword: ${password}` +
  `\n\nYour role is ${ROLES[person.role].name}. ${ROLES[person.role].you}`;

/** A message that tells a person how to sign in, ready to send. */
export default function ShareSignIn({ name, message, phone, onDone }: { name: string; message: string; phone?: string; onDone: () => void }) {
  const box = useRef<HTMLTextAreaElement>(null);
  const [copied, setCopied] = useState<"" | "yes" | "no">("");
  const digits = (phone ?? "").replace(/\D/g, "").slice(-10);
  const local = /^(localhost|127\.)/.test(window.location.hostname) && message.includes(window.location.origin);

  async function copy() {
    try {
      await navigator.clipboard.writeText(message);
      setCopied("yes");
    } catch {
      box.current?.select();
      setCopied("no");
    }
  }

  return (
    <section className={`${card} space-y-3 p-5`} aria-label={`How ${name} signs in`}>
      <h3 className="text-base font-semibold text-strong">Send this to {name}</h3>
      <textarea
        ref={box}
        readOnly
        aria-label="Message"
        value={message}
        rows={message.split("\n").length + 1}
        className="w-full max-w-2xl resize-y rounded-md border border-line bg-muted px-3 py-2 text-sm text-body outline-none"
      />
      {message.includes("Password:") && <p className="text-sm text-faint">The password can&apos;t be shown again after you close this. You can always set a new one.</p>}
      {local && <Notice tone="warn">The website is only on this computer for now, so this address won&apos;t open anywhere else until it&apos;s put online.</Notice>}
      <div className="flex flex-wrap items-center gap-2">
        <button onClick={copy} className={primary}>Copy message</button>
        {digits.length === 10 && (
          <a href={`https://wa.me/91${digits}?text=${encodeURIComponent(message)}`} target="_blank" rel="noreferrer" className={secondary}>Open in WhatsApp</a>
        )}
        <button onClick={onDone} className={secondary}>Done</button>
        <span role="status" className="text-sm text-faint">
          {copied === "yes" ? "Copied." : copied === "no" ? "Selected. Press Ctrl+C to copy." : ""}
        </span>
      </div>
    </section>
  );
}
