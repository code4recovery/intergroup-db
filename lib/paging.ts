import type { ReactNode } from "react";

/** Rows per page in list tables; the rest load as you scroll (see components/infinite-rows.tsx). */
export const PAGE_SIZE = 50;

export type RowPage = { rows: ReactNode; next: number | null };

/** Renders one page of `items` starting at `offset`, and says where the next page starts (null when done). */
export function pageOf<T>(items: T[], offset: number, render: (item: T) => ReactNode): RowPage {
  const end = offset + PAGE_SIZE;
  return { rows: items.slice(offset, end).map(render), next: end < items.length ? end : null };
}

/**
 * Renders the page of a list whose row ids were fixed when the page loaded, so rows added, removed
 * or re-sorted since don't shift later pages. `rows` must include every row the ids could name
 * (pass the unfiltered list); ids that no longer exist are skipped.
 */
export function pageOfIds<T>(ids: number[], offset: number, rows: T[], idOf: (row: T) => number, render: (row: T) => ReactNode): RowPage {
  const end = offset + PAGE_SIZE;
  const byId = new Map(rows.map((row) => [idOf(row), row]));
  const page = ids.slice(offset, end).flatMap((id) => {
    const row = byId.get(id);
    return row ? [render(row)] : [];
  });
  return { rows: page, next: end < ids.length ? end : null };
}
