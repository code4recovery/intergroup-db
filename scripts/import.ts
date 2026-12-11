/**
 * Imports meetings from the existing Google Sheet.
 *
 *   npm run import                 # fetch the sheet and import into an empty database
 *   npm run import -- file.csv     # import from a downloaded CSV instead
 *   npm run import -- --reset      # clear meetings/groups/locations first (refuses if editors have made changes)
 *   npm run import -- --reset --force
 *   npm run import -- --dry-run    # print the report without writing
 */
import { parse } from "csv-parse/sync";
import fs from "node:fs";
import { ne, sql } from "drizzle-orm";
import { db, schema } from "../lib/db";
import { ensureRegion } from "../lib/regions";
import { hasLanguage, typeCodeFromLabel, withDefaultLanguage } from "../lib/meeting-types";
import {
  clean,
  cleanEmail,
  cleanNotes,
  cleanUrl,
  cleanVenmo,
  groupKey,
  isApproximateAddress,
  parseDay,
  parseTime,
  slugify,
} from "../lib/normalize";
import { publishFeed } from "../lib/feed";
import { localToUtc } from "../lib/format";

const SHEET_ID = process.env.SHEET_ID ?? "12Ga8uwMG4WJ8pZ_SEU7vNETp_aQZ-2yNVsYDFqIwHyE";
const SHEET_GID = process.env.SHEET_GID ?? "0";

const args = process.argv.slice(2);
const flags = new Set(args.filter((a) => a.startsWith("--")));
const file = args.find((a) => !a.startsWith("--"));
const dryRun = flags.has("--dry-run");

type Row = Record<string, string>;

const report: Record<string, string[]> = {};
function note(section: string, message: string) {
  (report[section] ??= []).push(message);
}

function mostCommon<T>(values: T[], key: (v: T) => string = (v) => String(v)): T | undefined {
  const counts = new Map<string, { value: T; n: number }>();
  for (const v of values) {
    const k = key(v);
    const entry = counts.get(k) ?? { value: v, n: 0 };
    entry.n++;
    counts.set(k, entry);
  }
  return [...counts.values()].sort((a, b) => b.n - a.n)[0]?.value;
}

// --- regions ------------------------------------------------------------------

const REGION_FIXES: Record<string, string> = { holister: "Hollister" };

function normalizeRegions(rows: Row[]) {
  const raw = rows.map((r) => clean(r["Regions"])).filter((r): r is string => !!r);
  const cleaned = (label: string) =>
    label
      .split(">")
      .map((p) => clean(p)!)
      .filter(Boolean)
      .map((p) => REGION_FIXES[p.toLowerCase()] ?? p);
  // Canonical casing: the most common spelling of each segment.
  const casing = new Map<string, string>();
  for (const seg of raw.flatMap(cleaned)) {
    const k = seg.toLowerCase();
    const current = casing.get(k);
    const count = (s: string) => raw.flatMap(cleaned).filter((x) => x === s).length;
    if (!current || count(seg) > count(current)) casing.set(k, seg);
  }
  const paths = new Set(raw.map((l) => cleaned(l).map((s) => casing.get(s.toLowerCase())!).join(" > ")));
  // A bare name that only exists elsewhere as a sub-region (e.g. "Willow Glen") gets its parent.
  const children = new Map<string, string>();
  for (const p of paths) if (p.includes(" > ")) children.set(p.split(" > ").at(-1)!.toLowerCase(), p);
  const topLevel = new Set([...paths].filter((p) => !p.includes(" > ")).map((p) => p.toLowerCase()));

  return (label: string | null): string | null => {
    if (!label) return null;
    let path = cleaned(label).map((s) => casing.get(s.toLowerCase()) ?? s).join(" > ");
    if (!path.includes(" > ") && children.has(path.toLowerCase())) {
      const parent = children.get(path.toLowerCase())!.split(" > ")[0].toLowerCase();
      if (!topLevel.has(path.toLowerCase()) || parent !== path.toLowerCase()) {
        const fixed = children.get(path.toLowerCase())!;
        if (fixed !== path) note("Regions", `"${label}" → "${fixed}"`);
        path = fixed;
      }
    }
    if (path !== label) note("Regions", `"${label}" → "${path}"`);
    return path;
  };
}

// --- types --------------------------------------------------------------------

let englishAdded = 0;

function parseTypes(value: string, slug: string) {
  const codes = new Set<string>();
  for (const label of value.split(",").map((t) => t.trim()).filter(Boolean)) {
    const code = typeCodeFromLabel(label);
    if (code) codes.add(code);
    else note("Unknown types (dropped)", `${slug}: "${label}"`);
  }
  // Every meeting needs a language; meetings that list none are in English.
  if (!hasLanguage([...codes])) englishAdded++;
  return withDefaultLanguage([...codes]).sort();
}

// --- main -----------------------------------------------------------------------

async function loadRows(): Promise<Row[]> {
  let text: string;
  if (file) {
    text = fs.readFileSync(file, "utf8");
  } else {
    const url = `https://docs.google.com/spreadsheets/d/${SHEET_ID}/export?format=csv&gid=${SHEET_GID}`;
    const res = await fetch(url);
    if (!res.ok) throw new Error(`Could not download sheet (${res.status}). Is it shared with "anyone with the link"?`);
    text = await res.text();
  }
  const rows: Row[] = parse(text, { columns: true, skip_empty_lines: true, bom: true });
  checkColumns(rows);
  return rows;
}

// Columns every import needs. Without them nothing would be imported (and --reset would empty the database).
const REQUIRED_COLUMNS = ["Day", "Time", "Name", "Group", "Intergroup ID #", "Location", "Formatted Address", "Regions", "Types", "Slug"];

/** Stops the import when the first row isn't the column names, e.g. after the sheet was sorted with its header. */
function checkColumns(rows: Row[]) {
  const header = Object.keys(rows[0] ?? {});
  const missing = REQUIRED_COLUMNS.filter((c) => !header.includes(c));
  if (!missing.length) return;
  // Row numbers as the sheet shows them: the first row is row 1, so data row i is row i + 2.
  const headerAt = rows.findIndex((r) => {
    const values = Object.values(r);
    return values.includes("Name") && values.includes("Day");
  });
  throw new Error(
    `The sheet's first row should be its column names, but these are missing: ${missing.join(", ")}.` +
      (headerAt >= 0 ? ` The column names are on row ${headerAt + 2}: move that row back to the top.` : "") +
      " Nothing was changed.",
  );
}

async function main() {
  const rows = (await loadRows()).filter((r) => clean(r["Name"]));
  console.log(`Read ${rows.length} rows`);

  const existing = db.select({ n: sql<number>`count(*)` }).from(schema.meetings).get()!.n;
  if (existing && !flags.has("--reset") && !dryRun) {
    throw new Error(`The database already has ${existing} meetings. Use --reset to replace them.`);
  }
  if (flags.has("--reset") && !dryRun) {
    const edits = db
      .select({ n: sql<number>`count(*)` })
      .from(schema.changes)
      .where(ne(schema.changes.action, "import"))
      .get()!.n;
    if (edits && !flags.has("--force")) {
      throw new Error(`Editors have made ${edits} changes since the last import. Use --reset --force to discard them.`);
    }
  }

  const normalizeRegion = normalizeRegions(rows);

  // ---------- groups: unique by name (case/spacing/punctuation-insensitive)
  // `inferred` is for the report only: groups made from repeated meeting names rather than the Group column.
  type GroupDraft = { name: string; names: string[]; intergroupId?: string; inferred: boolean; rows: Row[] };
  const groups = new Map<string, GroupDraft>();
  for (const r of rows) {
    const name = clean(r["Group"]);
    if (!name) continue;
    const key = groupKey(name);
    const g = groups.get(key) ?? { name, names: [], inferred: false, rows: [] };
    g.names.push(name);
    g.rows.push(r);
    g.intergroupId ??= clean(r["Intergroup ID #"]) ?? undefined;
    groups.set(key, g);
  }
  for (const g of groups.values()) {
    g.name = mostCommon(g.names)!;
    const variants = [...new Set(g.names)];
    if (variants.length > 1) note("Group names merged", `${variants.map((v) => `"${v}"`).join(" + ")} → "${g.name}"`);
  }

  // Infer groups for rows without one, from repeated meeting names that share one place. Names are
  // matched whole: "10:10 Group -- In Person" and "10:10 Group -- Online" are different meetings.
  const groupless = rows.filter((r) => !clean(r["Group"]));
  const clusters = new Map<string, Row[]>();
  for (const r of groupless) {
    const key = groupKey(clean(r["Name"])!);
    clusters.set(key, [...(clusters.get(key) ?? []), r]);
  }
  // Meetings the sheet gives different Intergroup IDs are different groups, even with the same name:
  // split those clusters by ID, each named "<name> (<id>)". Meetings without an ID in a split cluster stay ungrouped.
  const candidates: { key: string; displayName: string; members: Row[] }[] = [];
  for (const [key, members] of clusters) {
    const displayName = mostCommon(members.map((r) => clean(r["Name"])!))!;
    const byId = new Map<string, Row[]>();
    for (const r of members) {
      const id = clean(r["Intergroup ID #"]);
      if (id) byId.set(id, [...(byId.get(id) ?? []), r]);
    }
    if (byId.size < 2) {
      candidates.push({ key, displayName, members });
      continue;
    }
    const unassigned = members.length - [...byId.values()].flat().length;
    note(
      "Groups split by Intergroup ID",
      `"${displayName}": ${[...byId.keys()].join(", ")}` +
        (unassigned ? ` (${unassigned} meetings without an ID left ungrouped)` : ""),
    );
    for (const [id, idMembers] of byId) {
      const name = `${displayName} (${id})`;
      candidates.push({ key: groupKey(name), displayName: name, members: idMembers });
    }
  }

  const inferredFor = new Map<Row, string>();
  for (const { key, displayName, members } of candidates) {
    if (groups.has(key)) {
      members.forEach((r) => inferredFor.set(r, key));
      note("Groups inferred", `${members.length} meetings named "${displayName}" → existing group "${groups.get(key)!.name}"`);
      continue;
    }
    if (members.length < 2) continue;
    const addresses = new Set(
      members.map((r) => clean(r["Formatted Address"])).filter((a) => a && !isApproximateAddress(a)),
    );
    const urls = new Set(members.map((r) => clean(r["Conference URL"])?.split("?")[0]).filter(Boolean));
    if (addresses.size > 1 || urls.size > 1) {
      note(
        "Groups NOT inferred (same name, different places)",
        `"${displayName}" (${members.length} meetings, ${addresses.size} addresses, ${urls.size} links)`,
      );
      continue;
    }
    groups.set(key, {
      name: displayName,
      names: [],
      inferred: true,
      rows: members,
      intergroupId: members.map((r) => clean(r["Intergroup ID #"])).find(Boolean) ?? undefined,
    });
    members.forEach((r) => inferredFor.set(r, key));
    note("Groups inferred", `"${displayName}" from ${members.length} meetings`);
  }

  // ---------- locations: unique by formatted address
  type LocationDraft = { address: string; rows: Row[] };
  const locations = new Map<string, LocationDraft>();
  const isOnlineOnly = (r: Row) => {
    const address = clean(r["Formatted Address"]);
    return isApproximateAddress(address) || /^online meeting$/i.test(clean(r["Location"]) ?? "");
  };
  for (const r of rows) {
    if (isOnlineOnly(r)) continue;
    const address = clean(r["Formatted Address"])!;
    const l = locations.get(address) ?? { address, rows: [] };
    l.rows.push(r);
    locations.set(address, l);
  }

  const coords = (value: string) => {
    const n = (clean(value) ?? "").split(",").map(Number);
    if (n.length === 2 && n.every(Number.isFinite)) return { latitude: n[0], longitude: n[1] };
    if (n.length === 4 && n.every(Number.isFinite)) return { latitude: (n[0] + n[2]) / 2, longitude: (n[1] + n[3]) / 2 };
    return null;
  };

  const cityOf = (address: string) => address.split(",").at(-3)?.trim().toLowerCase();

  if (dryRun) {
    console.log(`\nWould create ${groups.size} groups (${[...groups.values()].filter((g) => g.inferred).length} inferred) and ${locations.size} locations.`);
  }

  // Location name/region/coordinate choices (computed for the report even on a dry run)
  const locationValues = [...locations.values()].map((l) => {
    const names = l.rows
      .map((r) => clean(r["Location"]))
      .filter((n): n is string => !!n && n.toLowerCase() !== cityOf(l.address));
    const name = mostCommon(names, (n) => n.toLowerCase()) ?? null;
    const variants = [...new Set(names.map((n) => n))];
    if (variants.length > 1) note("Location names (most common kept)", `${l.address}: ${variants.map((v) => `"${v}"`).join(", ")} → "${name}"`);
    const regions = l.rows.map((r) => normalizeRegion(clean(r["Regions"]))).filter((x): x is string => !!x);
    // Prefer the most specific region: "San Jose > South San Jose" over "San Jose".
    const specific = regions.filter((r) => !regions.some((o) => o !== r && o.startsWith(`${r} > `)));
    const region = mostCommon(specific) ?? null;
    if (new Set(regions).size > 1) note("Location regions (most common kept)", `${l.address}: ${[...new Set(regions)].join(" / ")} → ${region}`);
    const point = mostCommon(l.rows.map((r) => coords(r["Coordinates"])).filter(Boolean), (c) => JSON.stringify(c));
    if (!point) note("Locations without coordinates", l.address);
    return { address: l.address, name, region, point };
  });

  if (dryRun) {
    for (const r of rows) parseTypes(r["Types"] ?? "", clean(r["Slug"]) ?? r["Name"]);
    printReport();
    return;
  }

  // ---------- write
  db.transaction((tx) => {
    if (flags.has("--reset")) {
      tx.delete(schema.changes).run();
      tx.delete(schema.requests).run();
      tx.delete(schema.meetings).run();
      tx.delete(schema.contacts).run();
      tx.delete(schema.groups).run();
      tx.delete(schema.locations).run();
      tx.delete(schema.regions).run();
    }
  });

  const groupIds = new Map<string, number>();
  for (const [key, g] of groups) {
    const row = db
      .insert(schema.groups)
      .values({ name: g.name, intergroupId: g.intergroupId ?? null })
      .returning()
      .get();
    groupIds.set(key, row.id);
    db.insert(schema.changes).values({ entityType: "group", entityId: row.id, action: "import" }).run();
  }

  const locationIds = new Map<string, number>();
  for (const l of locationValues) {
    const row = db
      .insert(schema.locations)
      .values({
        name: l.name,
        formattedAddress: l.address,
        latitude: l.point?.latitude ?? null,
        longitude: l.point?.longitude ?? null,
        geocodedLatitude: l.point?.latitude ?? null,
        geocodedLongitude: l.point?.longitude ?? null,
        regionId: l.region ? ensureRegion(l.region) : null,
      })
      .returning()
      .get();
    locationIds.set(l.address, row.id);
    db.insert(schema.changes).values({ entityType: "location", entityId: row.id, action: "import" }).run();
  }

  const slugs = new Set<string>();
  let imported = 0;
  for (const r of rows) {
    const name = clean(r["Name"])!;
    let slug = clean(r["Slug"]) ?? slugify(name);
    if (slugs.has(slug)) {
      let i = 2;
      while (slugs.has(`${slug}-${i}`)) i++;
      note("Duplicate slugs renamed", `${slug} → ${slug}-${i}`);
      slug = `${slug}-${i}`;
    }
    slugs.add(slug);

    const rawDay = r["Day"];
    const day = parseDay(rawDay);
    if (day == null) note("Rows with an unreadable day", `${slug}: "${rawDay}"`);
    const time = parseTime(r["Time"]);
    if (!time) note("Rows with an unreadable time", `${slug}: "${r["Time"]}"`);
    const endTime = parseTime(r["End Time"]);

    const explicitGroup = clean(r["Group"]);
    const groupId = explicitGroup ? groupIds.get(groupKey(explicitGroup)) : groupIds.get(inferredFor.get(r) ?? "");

    const online = isOnlineOnly(r);
    const address = clean(r["Formatted Address"]);
    const point = coords(r["Coordinates"]);
    const updated = clean(r["Updated"]);
    // The sheet has only a date, a local one: store midnight that day in California, in UTC.
    const updatedAt = updated && !Number.isNaN(Date.parse(updated))
      ? localToUtc(new Date(updated).toISOString().slice(0, 10) + " 00:00:00")
      : undefined;

    const types = parseTypes(r["Types"] ?? "", slug);
    const conferenceUrl = cleanUrl(r["Conference URL"]);
    if (online && !conferenceUrl && !clean(r["Conference Phone"]) && !types.includes("TC")) {
      note("Online meetings with no link or phone", slug);
    }

    const meeting = db
      .insert(schema.meetings)
      .values({
        slug,
        name,
        day,
        time,
        endTime,
        types,
        notes: cleanNotes(r["Notes"]),
        groupId: groupId ?? null,
        locationId: online ? null : locationIds.get(address!)!,
        approximateAddress: online ? address : null,
        latitude: online ? point?.latitude ?? null : null,
        longitude: online ? point?.longitude ?? null : null,
        regionId: online ? (normalizeRegion(clean(r["Regions"])) ? ensureRegion(normalizeRegion(clean(r["Regions"]))!) : null) : null,
        conferenceUrl,
        conferenceUrlNotes: cleanNotes(r["Conference URL Notes"]),
        conferencePhone: clean(r["Conference Phone"]),
        conferencePhoneNotes: cleanNotes(r["Conference Phone Notes"]),
        website: cleanUrl(r["Website"]),
        email: cleanEmail(r["Email"]),
        venmo: cleanVenmo(r["Venmo"]),
        paypal: clean(r["Paypal"]),
        ...(updatedAt ? { createdAt: updatedAt, updatedAt } : {}),
      })
      .returning()
      .get();
    db.insert(schema.changes).values({ entityType: "meeting", entityId: meeting.id, action: "import" }).run();
    imported++;
  }

  // The sheet has no dates for groups and locations: date each by its oldest meeting, not the import,
  // so they never make a meeting look newer in the feed.
  for (const table of ["groups", "locations"]) {
    const key = table === "groups" ? "group_id" : "location_id";
    db.run(
      sql.raw(`UPDATE ${table} SET created_at = m.updated, updated_at = m.updated
        FROM (SELECT ${key} AS id, min(updated_at) AS updated FROM meetings GROUP BY ${key}) AS m
        WHERE m.id = ${table}.id`),
    );
  }

  console.log(`\nImported ${imported} meetings, ${groupIds.size} groups, ${locationIds.size} locations.`);
  printReport();
  const feed = await publishFeed();
  console.log(`\nFeed written with ${feed.count} meetings${feed.uploaded ? " and uploaded to Tigris" : " (local only)"}.`);
}

function printReport() {
  for (const [section, lines] of Object.entries(report)) {
    const unique = [...new Set(lines)];
    console.log(`\n## ${section} (${unique.length})`);
    for (const line of unique) console.log(`  - ${line}`);
  }
  if (englishAdded) console.log(`\nEnglish added to ${englishAdded} meetings that listed no language.`);
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
