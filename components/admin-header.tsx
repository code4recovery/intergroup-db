"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, type ReactNode } from "react";
import { DatabaseIcon } from "./database-icon";

export type NavItem = { href: string; label: string; badge?: ReactNode };

const base = "flex items-center rounded-md px-3 py-1.5 text-sm whitespace-nowrap";
const active = "bg-stone-100 font-semibold text-stone-900 dark:bg-stone-200";
const inactive = "text-stone-600 hover:bg-stone-100 hover:text-stone-900 dark:hover:bg-stone-200";

function isActive(pathname: string, href: string) {
  return pathname === href || pathname.startsWith(`${href}/`);
}

/** Admin header: inline links on wide screens, a menu opened from the brand icon on phones. */
export function AdminHeader({ nav, account }: { nav: NavItem[]; account: ReactNode }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  const links = (onClick?: () => void) =>
    nav.map((item) => {
      const current = isActive(pathname, item.href);
      return (
        <Link
          key={item.href}
          href={item.href}
          onClick={onClick}
          aria-current={current ? "page" : undefined}
          className={`${base} ${current ? active : inactive}`}
        >
          {item.label}
          {item.badge}
        </Link>
      );
    });

  return (
    <header className="border-b border-stone-200 bg-surface">
      <div className="mx-auto flex max-w-6xl items-center gap-4 px-4 py-2">
        {/* On phones the brand icon opens the menu (an X closes it); on wider screens it links to Meetings. */}
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          aria-expanded={open}
          aria-controls="mobile-nav"
          aria-label={open ? "Close menu" : "Open menu"}
          className={`-ml-2 cursor-pointer rounded-md p-2 text-stone-900 hover:bg-stone-100 md:hidden dark:hover:bg-stone-200 ${open ? "bg-stone-100 dark:bg-stone-200" : ""}`}
        >
          {open ? (
            <svg aria-hidden viewBox="0 0 24 24" className="size-6" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round">
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          ) : (
            <DatabaseIcon className="size-6" />
          )}
        </button>
        <Link href="/meetings" aria-label="Meeting Database" title="Meeting Database" className="hidden text-stone-900 md:block">
          <DatabaseIcon className="size-6" />
        </Link>
        <nav aria-label="Main" className="hidden items-center gap-1 md:flex">
          {links()}
        </nav>
        <div className="ml-auto flex items-center gap-1">{account}</div>
      </div>
      {open && (
        <nav id="mobile-nav" aria-label="Main" className="flex flex-col gap-1 border-t border-stone-200 px-2 py-2 md:hidden">
          {links(() => setOpen(false))}
        </nav>
      )}
    </header>
  );
}
