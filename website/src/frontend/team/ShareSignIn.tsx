"use client";

import { useRef, useState } from "react";
import type { Admin, Contact } from "@/backend/admins";
import type { Manager } from "@/backend/managers";
import { card, Notice, primary, secondary } from "@/frontend/common/ui";

/** Past this many theatres, the message names a few and the app lists the rest. */
const NAMED = 10;

export const managerMessage = (m: Manager, theatres: string[], contact: Contact | null, password = "") =>
  `Hello ${m.name}, you can now enter your theatres' shows on Cine Exhibitors.` +
  (theatres.length > NAMED
    ? `\n\nYour ${theatres.length} theatres include ${theatres.slice(0, NAMED).join(", ")} and ${theatres.length - NAMED} more. The app lists them all.`
    : theatres.length
      ? `\n\nYour theatres: ${theatres.join(", ")}`
      : "") +
  `\n\n1. Open the Cine Exhibitors app on your phone.` +
  (m.username
    ? `\n2. Username: ${m.username}\nPassword: ${password || "the one you were given"}\n3. Tap Sign in.`
    : `\n2. Tap "Use my phone number" and type ${m.phone}\n3. Type the 6-digit code.`) +
  `\n4. When a show ends, tap it, choose the movie, and type how many tickets sold. Then type how many vehicles parked and the total from the canteen, and send it.` +
  (contact ? `\n\nQuestions? Call ${contact.name || "us"} on ${contact.phone}.` : "");

export const adminMessage = (a: Admin, password: string) =>
  `Hello ${a.name || "there"}, you're now an admin on Cine Exhibitors.` +
  `\n\nWebsite: ${window.location.origin}/login\nUsername: ${a.email}\nPassword: ${password}` +
  `\n\nThe same username and password work in the phone app.`;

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
