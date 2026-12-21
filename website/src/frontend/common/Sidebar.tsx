"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { Todo } from "@/backend/todo";
import { can, ROLES, type Right } from "@/shared/roles";
import { useApi } from "./api";
import { useWho } from "./OfficeRole";
import ThemeControls from "./ThemeControls";

type Item = { href: string; label: string; rights?: Right[]; icon: React.ReactNode };

/** Each role sees only the pages it uses. */
const NAV: { title: string; items: Item[] }[] = [
  {
    title: "Every day",
    items: [
      {
        href: "/admin/dashboard",
        label: "Dashboard",
        icon: (
          <path d="M3 13h8V3H3v10Zm0 8h8v-6H3v6Zm10 0h8V11h-8v10Zm0-18v6h8V3h-8Z" />
        ),
      },
      {
        href: "/admin/canteen-parking",
        label: "Shows",
        icon: (
          <>
            <path d="M3 8V5h18v3a2.5 2.5 0 0 0 0 5v6H3v-6a2.5 2.5 0 0 0 0-5Z" />
            <path d="M14 5v3m0 3v3m0 3v2" />
          </>
        ),
      },
      {
        href: "/admin/movies",
        label: "Movies",
        icon: (
          <>
            <path d="M3 5h18v14H3V5Z" />
            <path d="M7 5v14M17 5v14M3 9.7h4m-4 4.6h4m10-4.6h4m-4 4.6h4" />
          </>
        ),
      },
    ],
  },
  {
    title: "Money",
    items: [
      {
        href: "/admin/distributors",
        label: "Distributors",
        rights: ["run", "money"],
        icon: (
          <path d="M2 6h12v11H2V6Zm12 4h4l4 4v3h-8v-7ZM6.5 20a2 2 0 1 0 0-4 2 2 0 0 0 0 4Zm11 0a2 2 0 1 0 0-4 2 2 0 0 0 0 4Z" />
        ),
      },
      {
        href: "/admin/bookings",
        label: "Bookings",
        rights: ["run", "money"],
        icon: (
          <path d="M4 5h16v16H4V5Zm0 5h16M8 3v4m8-4v4m-7 8 2 2 4-4" />
        ),
      },
      {
        href: "/admin/bank",
        label: "Bank",
        rights: ["money"],
        icon: (
          <path d="M3 10 12 4l9 6H3Zm2 0v8m4.7-8v8m4.6-8v8M19 10v8M3 20h18" />
        ),
      },
    ],
  },
  {
    title: "Set up",
    items: [
      {
        href: "/admin/theatres",
        label: "Theatres",
        rights: ["run"],
        icon: (
          <path d="M4 4h16v4H4V4Zm0 6h16v10H4V10Zm3 3v4m5-4v4m5-4v4" />
        ),
      },
      {
        href: "/admin/team",
        label: "Team",
        rights: ["run"],
        icon: (
          <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm13 10v-2a4 4 0 0 0-3-3.87M16 3.13A4 4 0 0 1 16 11" />
        ),
      },
      {
        href: "/admin/managers",
        label: "Managers",
        rights: ["run"],
        icon: (
          <path d="M11 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm-7 10v-1a6 6 0 0 1 6-6h3m2 4 2 2 4-4" />
        ),
      },
      {
        href: "/admin/history",
        label: "Sign-ins",
        rights: ["team"],
        icon: (
          <>
            <path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" />
            <path d="M3 3v5h5" />
            <path d="M12 7v5l4 2" />
          </>
        ),
      },
    ],
  },
];

function SignOut() {
  return (
    <button
      onClick={async () => {
        await fetch("/api/auth/logout", { method: "POST" });
        window.location.href = "/login";
      }}
      title="Sign out"
      aria-label="Sign out"
      className="rounded-md p-1.5 text-white/80 hover:bg-white/20 hover:text-white"
    >
      <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
        <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9" />
      </svg>
    </button>
  );
}

/** Down the side on a computer; across the top on a phone. */
export default function Sidebar() {
  const pathname = usePathname();
  const { email, name, role } = useWho();
  const approves = can(role, "run");
  const { data } = useApi<Todo>(approves ? "/api/todo" : null, 60_000);
  const waiting = data?.waiting ?? 0;

  return (
    <aside
      className="flex shrink-0 flex-col text-white/90 md:sticky md:top-0 md:h-screen md:w-60"
      style={{ backgroundImage: "linear-gradient(180deg,#f97316 0%,#ea580c 55%,#c2410c 100%)" }}
    >
      <div className="flex h-16 items-center gap-3 px-5">
        <span
          className="grid h-9 w-9 place-items-center rounded-md bg-white text-sm font-bold tracking-tight text-[#ea580c] shadow-sm"
        >
          CE
        </span>
        <div className="flex-1 leading-tight">
          <p className="text-sm font-semibold text-white">Cine Exhibitors</p>
          <p className="text-[11px] text-white/70">Shows, bookings &amp; bank</p>
        </div>
        <div className="md:hidden">
          <SignOut />
        </div>
      </div>

      <nav className="flex gap-1 overflow-x-auto px-3 pb-3 md:block md:flex-1 md:overflow-y-auto md:py-3">
        {NAV.map((group) => {
          const items = group.items.filter((item) => !item.rights || can(role, ...item.rights));
          return items.length === 0 ? null : (
            <div key={group.title} className="flex gap-1 md:block md:space-y-0.5 md:pb-4">
              <p className="hidden px-3 pb-1 text-xs font-medium text-white/70 md:block">{group.title}</p>
              {items.map((item) => {
                const active = pathname.startsWith(item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    aria-current={active ? "page" : undefined}
                    className={`flex shrink-0 items-center gap-3 whitespace-nowrap rounded-md px-3 py-2 text-sm transition ${
                      active ? "bg-white/20 font-semibold text-white shadow-sm" : "text-white/85 hover:bg-white/10 hover:text-white"
                    }`}
                  >
                    <svg
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth={1.7}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      className="h-[18px] w-[18px]"
                    >
                      {item.icon}
                    </svg>
                    {item.label}
                    {item.label === "Shows" && waiting > 0 && (
                      <span className="ml-auto rounded-full bg-white px-2 text-xs font-semibold leading-5 text-[#c2410c]">
                        {waiting}
                        <span className="sr-only"> waiting for approval</span>
                      </span>
                    )}
                  </Link>
                );
              })}
            </div>
          );
        })}
      </nav>

      <div className="hidden space-y-4 border-t border-white/20 p-4 md:block">
        <ThemeControls />
        <div className="flex items-center gap-3">
          <span className="grid h-8 w-8 place-items-center rounded-full bg-white/20 text-xs font-semibold text-white">
            {(name || email).slice(0, 2).toUpperCase()}
          </span>
          <div className="min-w-0 flex-1 leading-tight">
            <p className="truncate text-xs font-medium text-white">{name || email}</p>
            <p className="truncate text-[11px] text-white/80" title={ROLES[role].you}>{ROLES[role].name}</p>
          </div>
          <SignOut />
        </div>
      </div>
    </aside>
  );
}
