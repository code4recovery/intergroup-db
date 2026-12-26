export type SortDir = "asc" | "desc";

/** The Groups list's sortable columns, with the direction the first click sorts in. */
const FIRST_DIR = { name: "asc", meetings: "desc", contacts: "desc", visit: "desc" } as const satisfies Record<string, SortDir>;
export type GroupSortKey = keyof typeof FIRST_DIR;
export type GroupSort = { key: GroupSortKey; dir: SortDir };

type Param = string | string[] | undefined;

/** The sort in the URL (`?sort=visit&dir=asc`); by name when there's none, or it isn't one we know. */
export function readGroupSort(sort: Param, dir: Param): GroupSort {
  const key = typeof sort === "string" && Object.hasOwn(FIRST_DIR, sort) ? (sort as GroupSortKey) : "name";
  return { key, dir: dir === "asc" || dir === "desc" ? dir : FIRST_DIR[key] };
}

/** What clicking a column's heading sorts by: that column, or the other way if it's already sorted by it. */
export function nextGroupSort(current: GroupSort, key: GroupSortKey): GroupSort {
  if (current.key !== key) return { key, dir: FIRST_DIR[key] };
  return { key, dir: current.dir === "asc" ? "desc" : "asc" };
}

/** URL parameters for a sort, leaving out what's the default. */
export function groupSortParams({ key, dir }: GroupSort): Record<string, string> {
  return { ...(key !== "name" ? { sort: key } : {}), ...(dir !== FIRST_DIR[key] ? { dir } : {}) };
}

type Row = { meetings: number; contacts: number; lastVisit: string | null };

/**
 * Sorts groups that are already in name order; ties stay in that order. A group that has never been
 * visited counts as visited longest ago, so oldest first puts the groups most due for a visit on top.
 */
export function sortGroups<T extends Row>(rows: T[], { key, dir }: GroupSort): T[] {
  if (key === "name") return dir === "asc" ? rows : rows.toReversed();
  const sign = dir === "asc" ? 1 : -1;
  if (key === "visit") {
    // YYYY-MM-DD dates sort as text; "" (never) comes before all of them.
    return rows.toSorted((a, b) => {
      const [x, y] = [a.lastVisit ?? "", b.lastVisit ?? ""];
      return x === y ? 0 : x < y ? -sign : sign;
    });
  }
  return rows.toSorted((a, b) => sign * (a[key] - b[key]));
}
