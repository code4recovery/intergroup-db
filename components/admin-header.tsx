"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Fragment, useState, type ReactNode } from "react";
import { DatabaseIcon } from "./database-icon";
import { ExternalLinkIcon } from "./external-link-icon";

/** `external` links open another site in a new window, marked with the external link icon. */
export type NavItem = { href: string; label: string; badge?: ReactNode; external?: boolean };

const base = "flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm whitespace-nowrap";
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
      if (item.external) {
        return (
          <a key={item.href} href={item.href} target="_blank" rel="noopener noreferrer" onClick={onClick} className={`${base} ${inactive}`}>
            {item.label}
            <ExternalLinkIcon />
            <span className="sr-only">(opens in a new window)</span>
          </a>
        );
      }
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
        {/* On phones the brand icon opens the menu (an X closes it); on wider screens it links to the first page. */}
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          aria-expanded={open}
          aria-controls="mobile-nav"
          className={`relative -ml-2 cursor-pointer rounded-md p-2 text-stone-900 hover:bg-stone-100 md:hidden dark:hover:bg-stone-200 ${open ? "bg-stone-100 dark:bg-stone-200" : ""}`}
        >
          <span className="sr-only">{open ? "Close menu" : "Open menu"}</span>
          {open ? (
            <svg aria-hidden viewBox="0 0 24 24" className="size-6" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round">
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          ) : (
            <>
              <DatabaseIcon className="size-6" />
              {/* The links' badges are out of sight while the menu is closed, so show them on the icon. */}
              <span className="absolute -top-0.5 left-6 flex">
                {nav.map((item) => item.badge && <Fragment key={item.href}>{item.badge}</Fragment>)}
              </span>
            </>
          )}
        </button>
        <Link href={nav[0]?.href ?? "/groups"} aria-label="Meeting Database" title="Meeting Database" className="hidden text-stone-900 md:block">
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
