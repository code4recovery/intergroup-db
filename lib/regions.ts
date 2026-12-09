import { and, eq, isNull } from "drizzle-orm";
import { db, schema } from "./db";

export type RegionRow = typeof schema.regions.$inferSelect;

/** All regions with their full path, e.g. { id, path: ["San Jose", "Downtown"], label: "San Jose > Downtown" } */
export function listRegions() {
  const rows = db.select().from(schema.regions).all();
  const byId = new Map(rows.map((r) => [r.id, r]));
  const pathOf = (r: RegionRow): string[] => {
    const parent = r.parentId ? byId.get(r.parentId) : undefined;
    return parent ? [...pathOf(parent), r.name] : [r.name];
  };
  return rows
    .map((r) => ({ id: r.id, path: pathOf(r), label: pathOf(r).join(" > ") }))
    .sort((a, b) => a.label.localeCompare(b.label));
}

export function regionPath(id: number | null | undefined): string[] {
  if (!id) return [];
  return listRegions().find((r) => r.id === id)?.path ?? [];
}

/** Finds or creates a region from a path like "San Jose > East San Jose". */
export function ensureRegion(label: string): number | null {
  const parts = label.split(">").map((p) => p.replace(/\s+/g, " ").trim()).filter(Boolean);
  let parentId: number | null = null;
  for (const name of parts) {
    const where = and(
      eq(schema.regions.name, name),
      parentId == null ? isNull(schema.regions.parentId) : eq(schema.regions.parentId, parentId),
    );
    const existing = db.select().from(schema.regions).where(where).get();
    parentId = existing
      ? existing.id
      : db.insert(schema.regions).values({ name, parentId }).returning().get().id;
  }
  return parentId;
}
