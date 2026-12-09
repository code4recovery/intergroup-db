/**
 * Pulls group service records from the Area Database (Airtable, read-only) and stores them on
 * matching groups. Groups are matched by their GSO / Area service number (groups.area_id).
 *
 *   AIRTABLE_TOKEN=… AIRTABLE_BASE_ID=… AIRTABLE_TABLE=Groups AIRTABLE_ID_FIELD="Service Number" npm run sync:area
 *
 * The table and field names are placeholders until the Area grants access and we can see the base.
 */
import { eq } from "drizzle-orm";
import { db, schema } from "../lib/db";
import { nowSql } from "../lib/format";

const token = process.env.AIRTABLE_TOKEN;
const base = process.env.AIRTABLE_BASE_ID;
const table = process.env.AIRTABLE_TABLE ?? "Groups";
const idField = process.env.AIRTABLE_ID_FIELD ?? "Service Number";
const fields = (process.env.AIRTABLE_FIELDS ?? "").split(",").map((f) => f.trim()).filter(Boolean);

async function main() {
  if (!token || !base) {
    console.log("AIRTABLE_TOKEN and AIRTABLE_BASE_ID are not set; skipping Area sync.");
    return;
  }
  const records: { id: string; fields: Record<string, unknown> }[] = [];
  let offset: string | undefined;
  do {
    const url = new URL(`https://api.airtable.com/v0/${base}/${encodeURIComponent(table)}`);
    if (offset) url.searchParams.set("offset", offset);
    for (const f of fields) url.searchParams.append("fields[]", f);
    const res = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
    if (!res.ok) throw new Error(`Airtable ${res.status}: ${await res.text()}`);
    const page = (await res.json()) as { records: typeof records; offset?: string };
    records.push(...page.records);
    offset = page.offset;
  } while (offset);

  const byServiceNumber = new Map(records.map((r) => [String(r.fields[idField] ?? "").trim(), r]));
  let matched = 0;
  for (const group of db.select().from(schema.groups).all()) {
    if (!group.areaId) continue;
    const record = byServiceNumber.get(group.areaId.trim());
    if (!record) continue;
    db.update(schema.groups).set({ areaRecord: record.fields, areaSyncedAt: nowSql() }).where(eq(schema.groups.id, group.id)).run();
    matched++;
  }
  console.log(`Fetched ${records.length} Area records; updated ${matched} groups.`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
