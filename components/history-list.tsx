import { and, desc, eq, inArray, isNotNull, ne, or, type SQL } from "drizzle-orm";
import Link from "next/link";
import { db, schema } from "@/lib/db";
import { formatDateTime } from "@/lib/format";
import { listRegions } from "@/lib/regions";

const ENTITY_PATHS: Record<string, string> = {
  meeting: "/meetings",
  group: "/groups",
  location: "/locations",
  request: "/requests",
};

type Diff = Record<string, [unknown, unknown]> | null;

/** Fields that hold another record's id, shown by name (linked when the record has a page). */
const REFERENCES = {
  groupId: { label: "group", path: "/groups" },
  locationId: { label: "location", path: "/locations" },
  regionId: { label: "region", path: null },
} as const;
type ReferenceField = keyof typeof REFERENCES;
const isReference = (field: string): field is ReferenceField => field in REFERENCES;

/** Names for the ids these changes refer to, by field. */
function referenceNames(diffs: Diff[]) {
  const ids = (field: ReferenceField) => {
    const out = new Set<number>();
    for (const d of diffs) for (const v of d?.[field] ?? []) if (typeof v === "number") out.add(v);
    return [...out];
  };
  const groupIds = ids("groupId");
  const locationIds = ids("locationId");
  const groups = groupIds.length
    ? db.select({ id: schema.groups.id, name: schema.groups.name }).from(schema.groups).where(inArray(schema.groups.id, groupIds)).all()
    : [];
  const locations = locationIds.length
    ? db
        .select({ id: schema.locations.id, name: schema.locations.name, address: schema.locations.formattedAddress })
        .from(schema.locations)
        .where(inArray(schema.locations.id, locationIds))
        .all()
    : [];
  return {
    groupId: new Map(groups.map((g) => [g.id, g.name])),
    locationId: new Map(locations.map((l) => [l.id, l.name ?? l.address])),
    regionId: ids("regionId").length ? new Map(listRegions().map((r) => [r.id, r.label])) : new Map<number, string>(),
  } satisfies Record<ReferenceField, Map<number, string>>;
}

/** An id as the record's name, linking to its page; a deleted record shows its number. */
function ReferenceValue({ field, id, names }: { field: ReferenceField; id: unknown; names: Map<number, string> }) {
  if (typeof id !== "number") return show(id);
  const { label, path } = REFERENCES[field];
  const name = names.get(id);
  if (!name) return <>{label} #{id}</>;
  return path ? (
    <Link className="link" href={`${path}/${id}`}>
      {name}
    </Link>
  ) : (
    <>{name}</>
  );
}

function show(value: unknown) {
  if (value == null || value === "") return <span className="text-stone-400">empty</span>;
  if (Array.isArray(value)) return value.join(", ");
  return String(value);
}

export function HistoryList({
  entityType,
  entityId,
  limit = 100,
  showEntity = false,
  hideBulkChanges = false,
}: {
  entityType?: (typeof schema.changes.$inferSelect)["entityType"];
  entityId?: number;
  limit?: number;
  showEntity?: boolean;
  hideBulkChanges?: boolean;
}) {
  const where: SQL[] = [];
  if (entityType) where.push(eq(schema.changes.entityType, entityType));
  if (entityId) where.push(eq(schema.changes.entityId, entityId));
  if (hideBulkChanges) {
    // Leave out bulk changes made by scripts: the import, and fixes like adding English (no user, no request).
    where.push(ne(schema.changes.action, "import"));
    where.push(or(isNotNull(schema.changes.userId), isNotNull(schema.changes.requestId))!);
  }
  const rows = db
    .select({ change: schema.changes, user: schema.users })
    .from(schema.changes)
    .leftJoin(schema.users, eq(schema.users.id, schema.changes.userId))
    .where(and(...where))
    .orderBy(desc(schema.changes.id))
    .limit(limit)
    .all();

  if (!rows.length) return <p className="text-sm text-stone-500">No changes yet.</p>;
  const names = referenceNames(rows.map((r) => r.change.diff));
  const value = (field: string, v: unknown) =>
    isReference(field) ? <ReferenceValue field={field} id={v} names={names[field]} /> : show(v);
  return (
    <ul className="divide-y divide-stone-100 text-sm">
      {rows.map(({ change, user }) => (
        <li key={change.id} className="py-2">
          <div className="flex flex-wrap gap-x-2 text-stone-600">
            <span className="font-medium text-stone-900">{user?.name ?? user?.email ?? (change.action === "import" ? "Import" : change.requestId ? "Public request" : "System")}</span>
            <span>{change.action}</span>
            {showEntity && ENTITY_PATHS[change.entityType] && (
              <Link className="link" href={`${ENTITY_PATHS[change.entityType]}/${change.entityId}`}>
                {change.entityType} #{change.entityId}
              </Link>
            )}
            {showEntity && !ENTITY_PATHS[change.entityType] && (
              <span>
                {change.entityType} #{change.entityId}
              </span>
            )}
            {change.requestId && (
              <Link className="link" href={`/requests/${change.requestId}`}>
                from request #{change.requestId}
              </Link>
            )}
            <span className="ml-auto text-stone-400">{formatDateTime(change.createdAt)}</span>
          </div>
          {change.diff && Object.keys(change.diff).length > 0 && (
            <dl className="mt-1 grid grid-cols-[max-content_1fr] gap-x-3 gap-y-0.5 text-xs">
              {Object.entries(change.diff).map(([field, [before, after]]) => (
                <div key={field} className="contents">
                  <dt className="text-stone-500">{isReference(field) ? REFERENCES[field].label : field}</dt>
                  <dd>
                    {change.action !== "create" && (
                      <>
                        <span className="text-red-700 line-through">{value(field, before)}</span> →{" "}
                      </>
                    )}
                    <span className="text-green-800">{value(field, after)}</span>
                  </dd>
                </div>
              ))}
            </dl>
          )}
        </li>
      ))}
    </ul>
  );
}
