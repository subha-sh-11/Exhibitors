"use client";

import { useEffect, useState } from "react";

// Light or dark, kept in this browser. The page script in app/layout.tsx puts it back before the
// page draws, so it never flashes the wrong one. The colour (blue) and the plain menu are fixed.

type Theme = "light" | "dark";

const Sun = (
  <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth={2} aria-hidden>
    <circle cx="12" cy="12" r="4" />
    <path d="M12 2v2m0 16v2M4 12H2m20 0h-2M5 5l1.5 1.5M17.5 17.5 19 19M19 5l-1.5 1.5M6.5 17.5 5 19" />
  </svg>
);
const Moon = (
  <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth={2} aria-hidden>
    <path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8Z" />
  </svg>
);

export default function ThemeControls() {
  const [theme, setTheme] = useState<Theme>("light");

  useEffect(() => {
    setTheme((localStorage.getItem("svf.theme") as Theme) || "light");
  }, []);

  function pick(t: Theme) {
    setTheme(t);
    localStorage.setItem("svf.theme", t);
    document.documentElement.setAttribute("data-theme", t);
  }

  return (
    <div className="side-well flex rounded-lg p-0.5" role="group" aria-label="Light or dark">
      {(
        [
          ["light", "Light", Sun],
          ["dark", "Dark", Moon],
        ] as const
      ).map(([t, text, icon]) => (
        <button
          key={t}
          aria-pressed={theme === t}
          onClick={() => pick(t)}
          className={`flex flex-1 items-center justify-center gap-1.5 rounded-md py-1.5 text-xs font-medium transition ${
            theme === t ? "side-on shadow-sm" : "side-button"
          }`}
        >
          {icon}
          {text}
        </button>
      ))}
    </div>
  );
}
