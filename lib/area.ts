/**
 * The Area Database (Airtable, read-only). Once a day the app imports every group in our districts
 * that isn't marked Inactive into area_groups, to suggest in the group form's service number field, and refreshes the
 * Area record stored on each linked group. `npm run sync:area` runs the same import by hand.
 *
 * Needs AIRTABLE_TOKEN and AIRTABLE_BASE_ID (and AIRTABLE_TABLE if the table isn't "Groups").
 */
import { and, asc, eq, sql } from "drizzle-orm";
import { db, schema } from "./db";
import { nowSql } from "./format";
import { cleanServiceNumber } from "./normalize";

/** Airtable column names. */
export const AREA_FIELDS = {
  serviceNumber: "Group ID",
  name: "Group Name",
  city: "Group City",
  district: "District",
  status: "Group Status",
} as const;

/** Districts whose groups are imported, by the number the District column starts with ("04 Santa Clara North"). */
export const AREA_DISTRICTS = ["04", "40", "17"];

const SYNC_EVERY_HOURS = 24;
const CHECK_EVERY_MINUTES = 60;

export type AreaRecord = { id: string; fields: Record<string, unknown> };
export type AreaGroup = typeof schema.areaGroups.$inferSelect;
/** What the service number field shows for a group. */
export type AreaSuggestion = Pick<AreaGroup, "serviceNumber" | "name" | "city">;

export const areaConfigured = () => Boolean(process.env.AIRTABLE_TOKEN && process.env.AIRTABLE_BASE_ID);

/** Every record in the Area's groups table. */
export async function fetchAreaRecords(): Promise<AreaRecord[]> {
  const base = process.env.AIRTABLE_BASE_ID;
  const table = process.env.AIRTABLE_TABLE || "Groups";
  const records: AreaRecord[] = [];
  let offset: string | undefined;
  do {
    const url = new URL(`https://api.airtable.com/v0/${base}/${encodeURIComponent(table)}`);
    if (offset) url.searchParams.set("offset", offset);
    const res = await fetch(url, {
      headers: { Authorization: `Bearer ${process.env.AIRTABLE_TOKEN}` },
      signal: AbortSignal.timeout(30_000),
    });
    if (!res.ok) throw new Error(`Airtable ${res.status}: ${await res.text()}`);
    const page = (await res.json()) as { records: AreaRecord[]; offset?: string };
    records.push(...page.records);
    offset = page.offset;
  } while (offset);
  return records;
}

const text = (value: unknown) => (typeof value === "string" && value.trim() ? value.trim() : null);
const statuses = (record: AreaRecord) => {
  const value = record.fields[AREA_FIELDS.status];
  return (Array.isArray(value) ? value : value ? [value] : []).map(String);
};

/**
 * Replaces area_groups with the records in AREA_DISTRICTS that have a valid service number and a
 * name and aren't Inactive, and refreshes the Area record on every group linked to one of them.
 */
export function storeAreaRecords(records: AreaRecord[]) {
  const syncedAt = nowSql();
  const byNumber = new Map<string, typeof schema.areaGroups.$inferInsert>();
  for (const record of records) {
    const serviceNumber = cleanServiceNumber(record.fields[AREA_FIELDS.serviceNumber]);
    const name = text(record.fields[AREA_FIELDS.name]);
    const status = statuses(record);
    const district = text(record.fields[AREA_FIELDS.district]);
    const districtNumber = district?.match(/^\d+/)?.[0];
    if (!serviceNumber || !name || status.includes("Inactive")) continue;
    if (!districtNumber || !AREA_DISTRICTS.includes(districtNumber)) continue;
    // A few numbers appear on more than one record: keep the Active one.
    if (byNumber.has(serviceNumber) && !status.includes("Active")) continue;
    byNumber.set(serviceNumber, {
      serviceNumber,
      name,
      city: text(record.fields[AREA_FIELDS.city]),
      district,
      status: status.join(", ") || null,
      record: record.fields,
      syncedAt,
    });
  }

  let linked = 0;
  db.transaction((tx) => {
    tx.delete(schema.areaGroups).run();
    for (const row of byNumber.values()) tx.insert(schema.areaGroups).values(row).run();
    for (const group of tx.select().from(schema.groups).all()) {
      const match = group.areaId ? byNumber.get(group.areaId) : undefined;
      if (!match) continue;
      tx.update(schema.groups).set({ areaRecord: match.record, areaSyncedAt: syncedAt }).where(eq(schema.groups.id, group.id)).run();
      linked++;
    }
  });
  return { imported: byNumber.size, linked };
}

/** Imports from Airtable now. Returns null when Airtable isn't configured. */
export async function syncArea() {
  if (!areaConfigured()) return null;
  return storeAreaRecords(await fetchAreaRecords());
}

/** When area_groups was last imported, or null if never. */
export function lastAreaSync(): string | null {
  return db.select({ at: sql<string | null>`max(${schema.areaGroups.syncedAt})` }).from(schema.areaGroups).get()?.at ?? null;
}

export function areaSyncDue(now = Date.now()) {
  const last = lastAreaSync();
  return !last || now - Date.parse(`${last.replace(" ", "T")}Z`) >= SYNC_EVERY_HOURS * 3_600_000;
}

const g = globalThis as { __areaSchedule?: NodeJS.Timeout };

/** Imports once a day while the server runs (checked hourly, and once right after it starts). */
export function startAreaSchedule() {
  if (!areaConfigured() || g.__areaSchedule) return;
  const check = async () => {
    if (!areaSyncDue()) return;
    try {
      const result = await syncArea();
      console.log(`Area sync: imported ${result?.imported} groups, linked ${result?.linked}.`);
    } catch (error) {
      console.error("Area sync failed:", error);
    }
  };
  setTimeout(check, 10_000).unref();
  g.__areaSchedule = setInterval(check, CHECK_EVERY_MINUTES * 60_000).unref();
}

/** The Area group with this service number, if it was imported. */
export function findAreaGroup(serviceNumber: string | null | undefined): AreaGroup | undefined {
  if (!serviceNumber) return undefined;
  return db.select().from(schema.areaGroups).where(eq(schema.areaGroups.serviceNumber, serviceNumber)).get();
}

/** Area groups whose name, city or service number contains every word of the query. */
export function searchAreaGroups(query: string, limit = 8): AreaSuggestion[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean).slice(0, 5);
  if (!words.length) return [];
  const t = schema.areaGroups;
  const haystack = sql`lower(${t.name} || ' ' || coalesce(${t.city}, '') || ' ' || ${t.serviceNumber})`;
  return db
    .select({ serviceNumber: t.serviceNumber, name: t.name, city: t.city })
    .from(t)
    .where(and(...words.map((word) => sql`instr(${haystack}, ${word}) > 0`)))
    // Names that start with the query first, then alphabetical.
    .orderBy(sql`instr(lower(${t.name}), ${words[0]}) <> 1`, asc(t.name))
    .limit(limit)
    .all();
}

/** How the group page lays out a group's Area record. */
/** Each row is one label and value, or two shown side by side. */
export type AreaRecordRow = [string, string][];
export type AreaRecordView = { name: string | null; group: AreaRecordRow[]; meeting: AreaRecordRow[] };

// An inner array is a row of fields shown side by side.
const GROUP_ORDER = [
  ["Group ID", "FNV"],
  "Group Status",
  ["District", "Sub District"],
  "Group Language",
  ["Group Start", "Group Status Check"],
  "Group Contact - Name",
  "Group Contact - #",
  ["Created", "Last Modified"],
];
const MEETING_ORDER = [["Meeting Day", "Meeting Time"], "Type/Format", "Format", "Language / Idioma", "First meeting date", "Group Location"];
const ADDRESS_PARTS = ["Group Address", "Group City", "Group State", "Group Zip"];
/** Columns the card leaves out. */
const HIDDEN = ["Members"];
const LABELS: Record<string, string> = { "Group ID": "Service number" };
const isRecordIds = (value: unknown) => Array.isArray(value) && value.length > 0 && value.every((v) => typeof v === "string" && /^rec[A-Za-z0-9]{14}$/.test(v));

/** "2022-02-25" or "2022-02-25T18:00:00.000Z" → "Feb 25, 2022"; anything else as it is. */
export function formatAreaValue(value: unknown): string {
  if (Array.isArray(value)) return value.map(formatAreaValue).join(", ");
  const text = String(value ?? "").trim();
  const date = text.match(/^\d{4}-\d{2}-\d{2}(T[\d:.]+Z?)?$/);
  if (!date) return text;
  return new Date(date[1] ? text : `${text}T00:00:00Z`).toLocaleDateString("en-US", {
    // A bare date is a calendar day; a timestamp is shown as the day it was here.
    timeZone: date[1] ? "America/Los_Angeles" : "UTC",
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

/**
 * Splits a group's Area record into its name, then the group's details, then its meeting info.
 * Street, city, state and ZIP become one address line under the location; Members and links to other Airtable records
 * are left out.
 */
export function areaRecordView(record: Record<string, unknown>): AreaRecordView {
  const values = new Map<string, string>();
  for (const [key, value] of Object.entries(record)) {
    if (key === AREA_FIELDS.name || ADDRESS_PARTS.includes(key) || HIDDEN.includes(key) || isRecordIds(value)) continue;
    const text = formatAreaValue(value);
    if (text) values.set(key, text);
  }
  const part = (key: string) => formatAreaValue(record[key]);
  const street = part("Group Address");
  const cityLine = [part("Group City"), [part("Group State"), part("Group Zip")].filter(Boolean).join(" ")].filter(Boolean).join(", ");
  const address = [street, cityLine].filter(Boolean).join(", ");
  // The address goes on its own line under the location's name, without a label of its own.
  const location = [values.get("Group Location"), address].filter(Boolean).join("\n");
  if (location) values.set("Group Location", location);

  const take = (rows: (string | string[])[]): AreaRecordRow[] =>
    rows.flatMap((row) => {
      const items = (Array.isArray(row) ? row : [row]).flatMap((key) => {
        const value = values.get(key);
        values.delete(key);
        return value ? [[LABELS[key] ?? key, value] as [string, string]] : [];
      });
      return items.length ? [items] : [];
    });
  const group = take(GROUP_ORDER);
  const meeting = take(MEETING_ORDER);
  // Columns the Area adds later go with the group details.
  group.push(...[...values].map(([key, value]) => [[LABELS[key] ?? key, value]] as AreaRecordRow));
  return { name: formatAreaValue(record[AREA_FIELDS.name]) || null, group, meeting };
}
