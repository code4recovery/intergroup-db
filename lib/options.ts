import "server-only";
import { isNull } from "drizzle-orm";
import { db, schema } from "./db";
import { listRegions } from "./regions";

/** Choices for the meeting form. */
export function formOptions() {
  const locations = db
    .select()
    .from(schema.locations)
    .all()
    .map((l) => ({ id: l.id, label: l.name ? `${l.name} — ${l.formattedAddress}` : l.formattedAddress }))
    .sort((a, b) => a.label.localeCompare(b.label));
  const groups = db
    .select({ name: schema.groups.name })
    .from(schema.groups)
    .all()
    .map((g) => g.name)
    .sort((a, b) => a.localeCompare(b));
  const regions = listRegions().map((r) => ({ id: r.id, label: r.label }));
  // Types used by at least one active meeting.
  const typesInUse = [
    ...new Set(
      db
        .select({ types: schema.meetings.types })
        .from(schema.meetings)
        .where(isNull(schema.meetings.archivedAt))
        .all()
        .flatMap((m) => m.types),
    ),
  ];
  return { locations, groups, regions, typesInUse };
}
