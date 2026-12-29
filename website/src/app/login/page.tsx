"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { rs } from "@/frontend/common/format";
import { AMOUNTS, NO_ONLINE, showTotals, type ShowSales } from "@/shared/lines";

// One show as the product records it. Made-up figures, and labelled as a sample.
const SAMPLE: ShowSales = {
  tickets: [
    { item: "Balcony", price: 150, qty: 120 },
    { item: "First class", price: 100, qty: 260 },
  ],
  canteen: 23500,
  parking: 3820,
  vehicles: [],
  other: 1200, online: 0, onlineBy: NO_ONLINE, is3d: false, mc: 5
};

function SampleShow() {
  const t = showTotals(SAMPLE);
  return (
    <div className="w-full max-w-md rounded-2xl bg-[#ffffff] p-6 shadow-2xl" aria-label="A sample show">
      <div className="flex items-baseline justify-between gap-4">
        <p className="text-base font-semibold text-[#141b26]">First show, 6:00 pm</p>
        <p className="text-xs text-[#5f6b7c]">Sample</p>
      </div>
      <p className="text-sm text-[#5f6b7c]">Screen 1</p>
      <p className="mt-5 flex justify-between border-b border-[#dbe3ee] pb-1 text-sm font-semibold text-[#1a2230]">
        Tickets <span className="tabular-nums">{rs(t.ticketTotal)}</span>
      </p>
      {SAMPLE.tickets.map((r) => (
        <p key={r.item} className="flex justify-between pt-1.5 text-sm text-[#3d4656]">
          {r.item} <span className="tabular-nums">{r.qty} × {rs(r.price ?? 0)}</span>
        </p>
      ))}
      {AMOUNTS.map((a) => (
        <p key={a.key} className="mt-4 flex justify-between border-b border-[#dbe3ee] pb-1 text-sm font-semibold text-[#1a2230]">
          {a.title} <span className="tabular-nums">{rs(SAMPLE[a.key])}</span>
        </p>
      ))}
      <p className="mt-5 flex items-baseline justify-between border-t-2 border-[#1d4ed8] pt-3 text-sm font-semibold text-[#1a2230]">
        Show collection <span className="text-2xl tabular-nums text-[#1d4ed8]">{rs(t.income)}</span>
      </p>
    </div>
  );
}

const input =
  "w-full rounded-lg border border-[#dbe3ee] bg-white px-3.5 py-2.5 text-sm text-[#1a2230] outline-none transition focus:border-[#2563eb] focus:ring-2 focus:ring-[#3b82f6]/25";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        router.replace(data.redirect || "/admin/dashboard");
        router.refresh();
      } else {
        setError(data.error || "Couldn't sign in. Try again.");
      }
    } catch {
      setError("Can't reach the server. Check your connection and try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex min-h-screen flex-col-reverse lg:flex-row">
      <aside
        className="flex w-full flex-col items-center justify-center gap-8 px-6 py-12 lg:w-[54%]"
        style={{ backgroundImage: "linear-gradient(135deg,#1e3a8a 0%,#1d4ed8 55%,#2563eb 100%)" }}
      >
        <h2 className="w-full max-w-md text-2xl font-bold leading-snug tracking-tight text-white">
          What every show collected, as soon as it ends.
        </h2>
        <SampleShow />
      </aside>

      <main className="flex w-full flex-1 items-center justify-center bg-[#f6f8fb] p-6 py-12">
        <div className="w-full max-w-sm">
          <div className="mb-8 flex items-center gap-3">
            <span className="grid h-10 w-10 place-items-center rounded-lg bg-[#2563eb] text-sm font-bold text-white">CE</span>
            <p className="text-base font-semibold text-[#1a2230]">Cine Exhibitors</p>
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-[#1a2230]">Admin sign in</h1>
          <p className="mb-6 mt-1 text-sm text-[#5f6b7c]">Managers sign in on the phone app.</p>

          <form onSubmit={submit} className="space-y-4">
            <label className="block text-sm font-medium text-[#3d4656]">
              <span className="mb-1.5 block">Username or email</span>
              <input type="text" autoCapitalize="none" spellCheck={false} required value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="username" className={input} />
            </label>
            <div>
              <label htmlFor="password" className="mb-1.5 block text-sm font-medium text-[#3d4656]">Password</label>
              <div className="relative">
                <input
                  id="password"
                  type={showPassword ? "text" : "password"}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  autoComplete="current-password"
                  className={`${input} pr-16`}
                />
                <button
                  type="button"
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute inset-y-0 right-0 px-3.5 text-sm font-medium text-[#1e40af]"
                >
                  {showPassword ? "Hide" : "Show"}
                </button>
              </div>
            </div>
            {error && <p role="alert" className="rounded-lg bg-rose-50 px-3 py-2 text-sm font-medium text-rose-700">{error}</p>}
            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-lg bg-[#1d4ed8] py-2.5 text-sm font-semibold text-white transition hover:bg-[#1e40af] disabled:cursor-wait disabled:opacity-80"
            >
              {loading ? "Signing in…" : "Sign in"}
            </button>
          </form>

          <div className="mt-10 border-t border-[#dbe3ee] pt-5 text-center text-xs text-[#5f6b7c]">
            <p>Powered by</p>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/lorven-logo.png" alt="Lorven AI Studio" className="mx-auto mt-2 h-8 w-auto" />
            <p className="mt-4">© 2026 Lorven AI Mediavision LLP</p>
          </div>
        </div>
      </main>
    </div>
  );
}
