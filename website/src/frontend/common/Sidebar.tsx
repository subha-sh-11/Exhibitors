"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { Todo } from "@/backend/todo";
import { useApi } from "./api";
import { useWho } from "./SignedIn";
import ThemeControls from "./ThemeControls";

type Item = { href: string; label: string; icon: React.ReactNode };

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
        href: "/admin/daily-report",
        label: "Daily report",
        icon: (
          <path d="M6 3h9l4 4v14H6V3Zm8 0v5h5M9 12h7M9 15h7M9 18h4" />
        ),
      },
      {
        href: "/admin/reports",
        label: "Reports",
        icon: (
          <path d="M4 20h16M7 16v-5m5 5V6m5 10v-8" />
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
        icon: (
          <path d="M2 6h12v11H2V6Zm12 4h4l4 4v3h-8v-7ZM6.5 20a2 2 0 1 0 0-4 2 2 0 0 0 0 4Zm11 0a2 2 0 1 0 0-4 2 2 0 0 0 0 4Z" />
        ),
      },
      {
        href: "/admin/cash-book",
        label: "Cash book",
        icon: (
          <path d="M5 3h14v18H5V3Zm4 0v18m3.5-13H16m-3.5 4H16" />
        ),
      },
      {
        href: "/admin/canteen",
        label: "Canteen",
        icon: (
          <path d="M4 8h12v6a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5V8Zm12 2h1.5a2.5 2.5 0 0 1 0 5H16M8 3v2m4-2v2" />
        ),
      },
    ],
  },
  {
    title: "Set up",
    items: [
      {
        href: "/admin/terms",
        label: "Terms",
        icon: (
          <path d="M7 3h7l5 5v13H7V3Zm7 0v5h5M10 13h6m-6 4h6m-6-8h1" />
        ),
      },
      {
        href: "/admin/theatres",
        label: "Theatres",
        icon: (
          <path d="M4 4h16v4H4V4Zm0 6h16v10H4V10Zm3 3v4m5-4v4m5-4v4" />
        ),
      },
      {
        href: "/admin/managers",
        label: "Managers",
        icon: (
          <path d="M11 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm-7 10v-1a6 6 0 0 1 6-6h3m2 4 2 2 4-4" />
        ),
      },
      {
        href: "/admin/admins",
        label: "Admins",
        icon: (
          <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm13 10v-2a4 4 0 0 0-3-3.87M16 3.13A4 4 0 0 1 16 11" />
        ),
      },
      {
        href: "/admin/history",
        label: "Sign-ins",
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
      className="side-button rounded-md p-1.5"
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
  const { email, name } = useWho();
  const { data } = useApi<Todo>("/api/todo", 60_000);
  const waiting = data?.waiting ?? 0;

  return (
    <aside
      className="side flex shrink-0 flex-col md:sticky md:top-0 md:h-screen md:w-60">
      <div className="flex h-16 items-center gap-3 px-5">
        <span
          className="side-logo grid h-9 w-9 place-items-center rounded-md text-sm font-bold tracking-tight shadow-sm"
        >
          CE
        </span>
        <div className="flex-1 leading-tight">
          <p className="side-strong text-sm font-semibold">Cine Exhibitors</p>
          <p className="side-soft text-[11px]">Shows, reports &amp; cash books</p>
        </div>
        <div className="md:hidden">
          <SignOut />
        </div>
      </div>

      <nav className="flex gap-1 overflow-x-auto px-3 pb-3 md:block md:flex-1 md:overflow-y-auto md:py-3">
        {NAV.map((group) => (
          <div key={group.title} className="flex gap-1 md:block md:space-y-0.5 md:pb-4">
            <p className="side-group hidden px-3 pb-1 text-[11px] font-bold uppercase tracking-wider md:block">{group.title}</p>
            {group.items.map((item) => {
              // Exact, so Canteen isn't lit on the Shows page (/admin/canteen-parking).
              const active = pathname === item.href || pathname.startsWith(item.href + "/");
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className="side-link flex shrink-0 items-center gap-3 whitespace-nowrap rounded-md px-3 py-2 text-sm transition"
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
                    <span className="side-badge ml-auto rounded-full px-2 text-xs font-semibold leading-5">
                      {waiting}
                      <span className="sr-only"> waiting for approval</span>
                    </span>
                  )}
                </Link>
              );
            })}
          </div>
        ))}
      </nav>

      <div className="side-line hidden space-y-4 border-t p-4 md:block">
        <ThemeControls />
        <div className="flex items-center gap-3">
          <span className="side-on grid h-8 w-8 place-items-center rounded-full text-xs font-semibold">
            {(name || email).slice(0, 2).toUpperCase()}
          </span>
          <div className="min-w-0 flex-1 leading-tight">
            <p className="side-strong truncate text-xs font-medium">{name || email}</p>
            <p className="side-soft truncate text-[11px]">Admin</p>
          </div>
          <SignOut />
        </div>
      </div>
    </aside>
  );
}
