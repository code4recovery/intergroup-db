import Link from "next/link";
import type { ReactNode } from "react";

/** A table heading that sorts by its column when clicked, with an arrow when the table is sorted by it. */
export function SortHeading({
  href,
  sorted,
  className = "",
  children,
}: {
  href: string;
  /** The direction the table is sorted in by this column, if it is. */
  sorted?: "asc" | "desc";
  className?: string;
  children: ReactNode;
}) {
  return (
    <th className={`whitespace-nowrap ${className}`} aria-sort={sorted && (sorted === "asc" ? "ascending" : "descending")}>
      <Link href={href} scroll={false} className={`relative hover:text-stone-900 ${sorted ? "text-stone-900" : ""}`}>
        {children}
        {/* Out of the flow, so the heading doesn't move when the arrow appears. */}
        {sorted && (
          <svg
            aria-hidden="true"
            viewBox="0 0 12 12"
            className={`absolute top-1/2 left-full ml-0.5 size-3 -translate-y-1/2 ${sorted === "asc" ? "rotate-180" : ""}`}
            fill="none"
            stroke="currentColor"
            strokeWidth={1.75}
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M6 2v8M3 7l3 3 3-3" />
          </svg>
        )}
      </Link>
    </th>
  );
}
