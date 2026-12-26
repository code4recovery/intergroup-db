import { describe, expect, it } from "vitest";
import { groupSortParams, nextGroupSort, readGroupSort, sortGroups, type GroupSort } from "@/lib/group-sort";

// In name order, as the list comes from the database.
const rows = [
  { name: "A", meetings: 2, contacts: 0, lastVisit: "2026-11-01" },
  { name: "B", meetings: 10, contacts: 1, lastVisit: null },
  { name: "C", meetings: 2, contacts: 3, lastVisit: "2026-12-05" },
  { name: "D", meetings: 1, contacts: 0, lastVisit: null },
];
const order = (key: GroupSort["key"], dir: GroupSort["dir"]) => sortGroups(rows, { key, dir }).map((r) => r.name).join("");

describe("sorting groups", () => {
  it("sorts by each column both ways, with ties by name", () => {
    expect(order("name", "asc")).toBe("ABCD");
    expect(order("name", "desc")).toBe("DCBA");
    expect(order("meetings", "desc")).toBe("BACD");
    expect(order("meetings", "asc")).toBe("DACB");
    expect(order("contacts", "desc")).toBe("CBAD");
    expect(order("contacts", "asc")).toBe("ADBC");
  });

  it("counts never visited as longest ago", () => {
    expect(order("visit", "desc")).toBe("CABD");
    expect(order("visit", "asc")).toBe("BDAC");
  });

  it("reads the URL, falling back to name", () => {
    expect(readGroupSort(undefined, undefined)).toEqual({ key: "name", dir: "asc" });
    expect(readGroupSort("visit", undefined)).toEqual({ key: "visit", dir: "desc" });
    expect(readGroupSort("toString", "sideways")).toEqual({ key: "name", dir: "asc" });
    expect(readGroupSort(["visit", "name"], "desc")).toEqual({ key: "name", dir: "desc" });
  });

  it("flips a sorted column and survives a trip through the URL", () => {
    let sort = readGroupSort(undefined, undefined);
    for (const [key, dir] of [["name", "desc"], ["name", "asc"], ["visit", "desc"], ["visit", "asc"], ["meetings", "desc"]] as const) {
      const next = groupSortParams(nextGroupSort(sort, key));
      sort = readGroupSort(next.sort, next.dir);
      expect(sort).toEqual({ key, dir });
    }
  });
});
