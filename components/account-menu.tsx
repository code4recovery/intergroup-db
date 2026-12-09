"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";

/** The signed-in person's name, opening a menu with account links. */
export function AccountMenu({
  label,
  isAdmin,
  signOut,
}: {
  label: string;
  isAdmin: boolean;
  signOut: () => Promise<void>;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointer = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="menu"
        aria-expanded={open}
        className="flex cursor-pointer items-center gap-1 rounded-md px-2 py-1.5 text-sm text-stone-700 hover:bg-stone-100 dark:hover:bg-stone-200"
      >
        <span className="max-w-40 truncate">{label}</span>
        <svg aria-hidden viewBox="0 0 20 20" className={`size-4 transition-transform ${open ? "rotate-180" : ""}`} fill="currentColor">
          <path d="M5.23 7.21a.75.75 0 0 1 1.06.02L10 11.17l3.71-3.94a.75.75 0 1 1 1.08 1.04l-4.25 4.5a.75.75 0 0 1-1.08 0l-4.25-4.5a.75.75 0 0 1 .02-1.06Z" />
        </svg>
      </button>
      {open && (
        <div
          role="menu"
          className="absolute right-0 top-full z-20 mt-1 w-44 overflow-hidden rounded-md border border-stone-200 bg-surface py-1 text-sm shadow-lg"
        >
          {isAdmin && (
            <Link
              href="/users"
              role="menuitem"
              onClick={() => setOpen(false)}
              className="block px-3 py-2 text-stone-700 hover:bg-stone-100 dark:hover:bg-stone-200"
            >
              Users
            </Link>
          )}
          <form action={signOut}>
            <button
              role="menuitem"
              className="block w-full cursor-pointer px-3 py-2 text-left text-stone-700 hover:bg-stone-100 dark:hover:bg-stone-200"
            >
              Sign out
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
