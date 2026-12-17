"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { rs } from "@/frontend/common/format";
import { showTotals, type ShowLines } from "@/shared/lines";

// One show as the product records it. Made-up figures, and labelled as a sample.
const SAMPLE: ShowLines = {
  tickets: [
    { item: "Balcony", price: 150, qty: 120 },
    { item: "First class", price: 100, qty: 260 },
  ],
  canteen: [
    { item: "Popcorn", price: 120, qty: 84 },
    { item: "Soft drink", price: 60, qty: 110 },
    { item: "Combo", price: 220, qty: 31 },
  ],
  parking: [
    { type: "Two-wheeler", rate: 20, vehicles: 96, slots: 150 },
    { type: "Four-wheeler", rate: 50, vehicles: 38, slots: 60 },
  ],
  other: [{ item: "3D glasses", price: 30, qty: 40 }],
};

function SampleShow() {
  const t = showTotals(SAMPLE);
  const items = (rows: ShowLines["canteen"]) => rows.map((r) => ({ name: r.item, price: r.price ?? 0, sold: r.qty ?? 0 }));
  const parts = [
    { title: "Tickets", total: t.ticketTotal, rows: items(SAMPLE.tickets) },
    { title: "Canteen", total: t.canteenTotal, rows: items(SAMPLE.canteen) },
    { title: "Parking", total: t.parkingTotal, rows: SAMPLE.parking.map((p) => ({ name: p.type, price: p.rate ?? 0, sold: p.vehicles ?? 0 })) },
    { title: "Other income", total: t.otherTotal, rows: items(SAMPLE.other) },
  ];
  return (
    <div className="w-full max-w-md rounded-2xl bg-[#fffdfa] p-6 shadow-2xl" aria-label="A sample show">
      <div className="flex items-baseline justify-between gap-4">
        <p className="text-base font-semibold text-[#2a1b09]">First show, 6:00 pm</p>
        <p className="text-xs text-[#8a6a53]">Sample</p>
      </div>
      <p className="text-sm text-[#8a6a53]">Screen 1</p>
      {parts.map((p) => (
        <div key={p.title} className="mt-4">
          <p className="flex justify-between border-b border-[#f0dcc9] pb-1 text-sm font-semibold text-[#3d2415]">
            {p.title} <span className="tabular-nums">{rs(p.total)}</span>
          </p>
          {p.rows.map((r) => (
            <p key={r.name} className="flex justify-between pt-1.5 text-sm text-[#6b4a35]">
              {r.name} <span className="tabular-nums">{rs(r.price)} × {r.sold}</span>
            </p>
          ))}
        </div>
      ))}
      <p className="mt-5 flex items-baseline justify-between border-t-2 border-[#c2410c] pt-3 text-sm font-semibold text-[#3d2415]">
        Show collection <span className="text-2xl tabular-nums text-[#c2410c]">{rs(t.income)}</span>
      </p>
    </div>
  );
}

const input =
  "w-full rounded-lg border border-[#f0dcc9] bg-white px-3.5 py-2.5 text-sm text-[#3d2415] outline-none transition focus:border-[#ea580c] focus:ring-2 focus:ring-[#f97316]/25";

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
        style={{ backgroundImage: "linear-gradient(135deg,#7c2d12 0%,#c2410c 55%,#ea580c 100%)" }}
      >
        <h2 className="w-full max-w-md text-2xl font-bold leading-snug tracking-tight text-white">
          What every show collected, as soon as it ends.
        </h2>
        <SampleShow />
      </aside>

      <main className="flex w-full flex-1 items-center justify-center bg-[#fff8f1] p-6 py-12">
        <div className="w-full max-w-sm">
          <div className="mb-8 flex items-center gap-3">
            <span className="grid h-10 w-10 place-items-center rounded-lg bg-[#ea580c] text-sm font-bold text-white">CE</span>
            <p className="text-base font-semibold text-[#3d2415]">Cine Exhibitors</p>
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-[#3d2415]">Office sign in</h1>
          <p className="mb-6 mt-1 text-sm text-[#8a6a53]">Representatives sign in on the phone app.</p>

          <form onSubmit={submit} className="space-y-4">
            <label className="block text-sm font-medium text-[#6b4a35]">
              <span className="mb-1.5 block">Username or email</span>
              <input type="text" autoCapitalize="none" spellCheck={false} required value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="username" className={input} />
            </label>
            <div>
              <label htmlFor="password" className="mb-1.5 block text-sm font-medium text-[#6b4a35]">Password</label>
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
                  className="absolute inset-y-0 right-0 px-3.5 text-sm font-medium text-[#9a3412]"
                >
                  {showPassword ? "Hide" : "Show"}
                </button>
              </div>
            </div>
            {error && <p role="alert" className="rounded-lg bg-rose-50 px-3 py-2 text-sm font-medium text-rose-700">{error}</p>}
            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-lg bg-[#c2410c] py-2.5 text-sm font-semibold text-white transition hover:bg-[#9a3412] disabled:cursor-wait disabled:opacity-80"
            >
              {loading ? "Signing in…" : "Sign in"}
            </button>
          </form>

          <div className="mt-10 border-t border-[#f0dcc9] pt-5 text-center text-xs text-[#8a6a53]">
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
