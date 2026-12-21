"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { createPortal } from "react-dom";

/** A panel that slides over the page from the right, for adding or changing one thing. Escape closes it.
 *  It's drawn on the page's body, so the spacing of the list it opens from doesn't move it. */
export default function Drawer({
  label,
  eyebrow,
  title,
  sub,
  action,
  wide = false,
  onClose,
  footer,
  children,
}: {
  /** What a screen reader calls the panel. */
  label: string;
  eyebrow: string;
  title: string;
  sub?: ReactNode;
  /** Beside the close button, such as "How to sign in". */
  action?: ReactNode;
  wide?: boolean;
  onClose: () => void;
  footer: ReactNode;
  children: ReactNode;
}) {
  const panel = useRef<HTMLElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  // The latest onClose, so a parent's new function doesn't reset focus.
  const close = useRef(onClose);
  useEffect(() => {
    close.current = onClose;
  }, [onClose]);

  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    if (!panel.current?.querySelector("[autofocus]")) closeButton.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close.current();
      if (e.key !== "Tab") return;
      // Keyboard focus stays inside the panel while it's open.
      const items = panel.current?.querySelectorAll<HTMLElement>(
        "button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), a[href]"
      );
      if (!items?.length) return;
      const first = items[0];
      const last = items[items.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    const { overflow } = document.body.style;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
      before?.focus?.();
    };
  }, []);

  return createPortal(
    <>
      <div className="fixed inset-0 z-40 bg-black/40" onClick={onClose} aria-hidden="true" />
      <aside
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-label={label}
        className={`fixed inset-y-0 right-0 z-50 flex w-full flex-col border-l border-line bg-canvas shadow-2xl ${wide ? "max-w-3xl" : "max-w-xl"}`}
      >
        <header className="flex items-start gap-3 border-b border-line bg-surface px-6 py-4">
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold uppercase tracking-wider text-faint">{eyebrow}</p>
            <h2 className="mt-0.5 truncate text-xl font-semibold tracking-tight text-strong">{title}</h2>
            {sub && <p className="text-sm text-faint">{sub}</p>}
          </div>
          {action && <div className="shrink-0 self-center">{action}</div>}
          <button
            ref={closeButton}
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="shrink-0 rounded-md border border-line p-2 text-faint hover:bg-chip hover:text-strong"
          >
            <svg viewBox="0 0 20 20" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" aria-hidden="true">
              <path d="M5 5l10 10M15 5L5 15" />
            </svg>
          </button>
        </header>
        <div className="flex-1 space-y-5 overflow-y-auto px-6 py-5">{children}</div>
        <footer className="flex flex-wrap items-center gap-2 border-t border-line bg-surface px-6 py-3">{footer}</footer>
      </aside>
    </>,
    document.body
  );
}

/** A titled box inside a drawer, like Theatres in Add manager. */
export function Panel({ title, note, children }: { title: string; note?: string; children: ReactNode }) {
  return (
    <section className="rounded-lg border border-line bg-surface p-4">
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h3 className="text-base font-semibold text-strong">{title}</h3>
        {note && <p className="text-sm text-faint">{note}</p>}
      </div>
      {children}
    </section>
  );
}
