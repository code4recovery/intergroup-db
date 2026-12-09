import { describe, expect, it } from "vitest";
import { PAGE_SIZE, pageOf, pageOfIds, type RowPage } from "@/lib/paging";

const range = (n: number) => Array.from({ length: n }, (_, i) => i + 1);
// Tests render each row as its number; RowPage types rows as React content.
const rowsOf = (page: RowPage) => page.rows as number[];

describe("pageOf", () => {
  it("returns the first page and where the next starts", () => {
    const page = pageOf(range(120), 0, (n) => n);
    expect(page.rows).toEqual(range(PAGE_SIZE));
    expect(page.next).toBe(PAGE_SIZE);
  });

  it("ends with next = null", () => {
    const page = pageOf(range(120), 100, (n) => n);
    expect(page.rows).toEqual(range(120).slice(100));
    expect(page.next).toBeNull();
  });

  it("handles a list that fits on one page", () => {
    expect(pageOf(range(3), 0, (n) => n)).toEqual({ rows: [1, 2, 3], next: null });
    expect(pageOf([], 0, (n) => n)).toEqual({ rows: [], next: null });
  });
});

describe("pageOfIds", () => {
  const rows = range(120).map((id) => ({ id, name: `Meeting ${id}` }));

  it("keeps the order of the ids fixed at page load", () => {
    const ids = range(120).reverse();
    const page = pageOfIds(ids, 50, rows, (r) => r.id, (r) => r.id);
    expect(page.rows).toEqual(ids.slice(50, 100));
    expect(page.next).toBe(100);
  });

  it("skips rows deleted since the page loaded, without shifting later pages", () => {
    const ids = range(120);
    const remaining = rows.filter((r) => r.id !== 60);
    const page = pageOfIds(ids, 50, remaining, (r) => r.id, (r) => r.id);
    expect(rowsOf(page)).toHaveLength(PAGE_SIZE - 1);
    expect(rowsOf(page)).not.toContain(60);
    expect(rowsOf(page).at(-1)).toBe(100);
  });

  it("ignores rows added since the page loaded", () => {
    const ids = range(60);
    const page = pageOfIds(ids, 50, [...rows, { id: 999, name: "New" }], (r) => r.id, (r) => r.id);
    expect(page.rows).toEqual(range(60).slice(50));
    expect(page.next).toBeNull();
  });
});
