import { and, desc, eq, inArray, isNotNull, ne, or, type SQL } from "drizzle-orm";
import Link from "next/link";
import { db, schema } from "@/lib/db";
import { dayName, formatDateTime, formatTime } from "@/lib/format";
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

type Change = typeof schema.changes.$inferSelect;
type User = typeof schema.users.$inferSelect;

/** Names for the records these changes are about, keyed "type:id". Requests have no name. */
function entityNames(changes: Change[]) {
  const ids = (type: Change["entityType"]) => [...new Set(changes.filter((c) => c.entityType === type).map((c) => c.entityId))];
  const names = new Map<string, string>();
  const add = (type: string, rows: { id: number; name: string | null }[]) => {
    for (const row of rows) if (row.name) names.set(`${type}:${row.id}`, row.name);
  };
  const tables = { group: schema.groups, contact: schema.contacts } as const;
  for (const [type, table] of Object.entries(tables)) {
    const list = ids(type as Change["entityType"]);
    if (list.length) add(type, db.select({ id: table.id, name: table.name }).from(table).where(inArray(table.id, list)).all());
  }
  const meetingIds = ids("meeting");
  if (meetingIds.length) {
    const t = schema.meetings;
    add(
      "meeting",
      db
        .select({ id: t.id, name: t.name, day: t.day, time: t.time })
        .from(t)
        .where(inArray(t.id, meetingIds))
        .all()
        // "Name (Tuesday, 7:30 PM)"
        .map((m) => ({ id: m.id, name: `${m.name} (${[dayName(m.day), formatTime(m.time)].filter(Boolean).join(", ")})` })),
    );
  }
  const locationIds = ids("location");
  if (locationIds.length) {
    const t = schema.locations;
    add(
      "location",
      db
        .select({ id: t.id, name: t.name, address: t.formattedAddress })
        .from(t)
        .where(inArray(t.id, locationIds))
        .all()
        .map((l) => ({ id: l.id, name: l.name ?? l.address })),
    );
  }
  const userIds = ids("user");
  if (userIds.length) {
    const t = schema.users;
    add(
      "user",
      db
        .select({ id: t.id, name: t.name, email: t.email })
        .from(t)
        .where(inArray(t.id, userIds))
        .all()
        .map((u) => ({ id: u.id, name: u.name ?? u.email })),
    );
  }
  return names;
}

/** The group of each visit these changes are about, by visit id. */
function visitGroups(changes: Change[]) {
  const ids = [...new Set(changes.filter((c) => c.entityType === "visit").map((c) => c.entityId))];
  if (!ids.length) return new Map<number, { id: number; name: string }>();
  const rows = db
    .select({ visitId: schema.visits.id, id: schema.groups.id, name: schema.groups.name })
    .from(schema.visits)
    .innerJoin(schema.groups, eq(schema.groups.id, schema.visits.groupId))
    .where(inArray(schema.visits.id, ids))
    .all();
  return new Map(rows.map((r) => [r.visitId, { id: r.id, name: r.name }]));
}

/** The group of each contact these changes are about, by contact id. */
function contactGroups(changes: Change[]) {
  const ids = [...new Set(changes.filter((c) => c.entityType === "contact").map((c) => c.entityId))];
  if (!ids.length) return new Map<number, { id: number; name: string }>();
  const rows = db
    .select({ contactId: schema.contacts.id, id: schema.groups.id, name: schema.groups.name })
    .from(schema.contacts)
    .innerJoin(schema.groups, eq(schema.groups.id, schema.contacts.groupId))
    .where(inArray(schema.contacts.id, ids))
    .all();
  return new Map(rows.map((r) => [r.contactId, { id: r.id, name: r.name }]));
}

/** A deleted record's name, from the last name its changes recorded. */
function nameFromDiff(diff: Diff) {
  const [before, after] = diff?.name ?? [];
  const name = after ?? before;
  return typeof name === "string" && name ? name : undefined;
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

/** "update" -> "updated", "create" -> "created". */
const pastTense = (action: string) => (action.endsWith("e") ? `${action}d` : `${action}ed`);
const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** Who made a change; null for the import, whose line reads "Imported meeting …". */
function who(change: Change, user: User | null) {
  if (user) return user.name ?? user.email;
  if (change.action === "import") return null;
  return change.requestId ? "Public request" : "System";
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
  const entities = showEntity ? entityNames(rows.map((r) => r.change)) : new Map<string, string>();
  const groupsOfContacts = showEntity ? contactGroups(rows.map((r) => r.change)) : new Map<number, { id: number; name: string }>();
  const groupsOfVisits = showEntity ? visitGroups(rows.map((r) => r.change)) : new Map<number, { id: number; name: string }>();
  // A new contact's or visit's group is already in its list of fields.
  const parentGroup = (change: Change) => {
    if (change.action === "create") return undefined;
    if (change.entityType === "contact") return groupsOfContacts.get(change.entityId);
    if (change.entityType === "visit") return groupsOfVisits.get(change.entityId);
  };
  const entityLabel = (change: Change) =>
    entities.get(`${change.entityType}:${change.entityId}`) ?? nameFromDiff(change.diff) ?? `#${change.entityId}`;
  const value = (field: string, v: unknown) =>
    isReference(field) ? <ReferenceValue field={field} id={v} names={names[field]} /> : show(v);
  return (
    <ul className="divide-y divide-stone-100 text-sm">
      {rows.map(({ change, user }) => (
        <li key={change.id} className="py-2">
          <div className="flex flex-wrap gap-x-2 text-stone-600">
            <span>
              {who(change, user) ? (
                <>
                  <span className="font-medium text-stone-900">{who(change, user)}</span> {pastTense(change.action)}
                </>
              ) : (
                <span className="font-medium text-stone-900">{capitalize(pastTense(change.action))}</span>
              )}
              {showEntity && (
                <>
                  {" "}
                  {change.entityType}{" "}
                  {ENTITY_PATHS[change.entityType] ? (
                    <Link className="link" href={`${ENTITY_PATHS[change.entityType]}/${change.entityId}`}>
                      {entityLabel(change)}
                    </Link>
                  ) : (
                    entityLabel(change)
                  )}
                  {parentGroup(change) && (
                    <>
                      {" "}
                      of group{" "}
                      <Link className="link" href={`/groups/${parentGroup(change)!.id}`}>
                        {parentGroup(change)!.name}
                      </Link>
                    </>
                  )}
                </>
              )}
              {change.requestId && (
                <>
                  {" "}
                  from{" "}
                  <Link className="link" href={`/requests/${change.requestId}`}>
                    request #{change.requestId}
                  </Link>
                </>
              )}
            </span>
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
