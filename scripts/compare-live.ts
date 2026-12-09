/**
 * Compares this database's feed with the live meeting list, meeting by meeting (matched by slug).
 *
 *   npm run compare                      # against the live feed used by aasanjose.org/meetings
 *   npm run compare -- path/or/url.json  # against another Meeting Guide feed
 *   npm run compare -- --all             # list every difference, not just the first few per field
 */
import fs from "node:fs";
import { withDefaultLanguage } from "../lib/meeting-types";
import { buildFeed } from "../lib/feed";

const LIVE_URL =
  process.env.LIVE_FEED_URL ??
  `https://sheets.code4recovery.org/storage/${process.env.SHEET_ID ?? "12Ga8uwMG4WJ8pZ_SEU7vNETp_aQZ-2yNVsYDFqIwHyE"}.json`;

const args = process.argv.slice(2);
const source = args.find((a) => !a.startsWith("--")) ?? LIVE_URL;
const showAll = args.includes("--all");
const EXAMPLES = showAll ? Infinity : 5;

type Meeting = Record<string, unknown>;

// Types the live converter adds on its own; Meeting Guide apps derive them from other fields.
const DERIVED_TYPES = new Set(["DB", "ONL", "TC"]);

const text = (v: unknown) => (v == null ? "" : String(v).replace(/\s+/g, " ").trim());
const lower = (v: unknown) => text(v).toLowerCase();
const isEmptyNote = (v: unknown) => !/[\p{L}\p{N}]/u.test(text(v));

function coords(m: Meeting): [number, number] | null {
  if (typeof m.latitude === "number" && typeof m.longitude === "number") return [m.latitude, m.longitude];
  const n = text(m.coordinates).split(",").map(Number);
  if (n.length === 2 && n.every(Number.isFinite)) return [n[0], n[1]];
  if (n.length === 4 && n.every(Number.isFinite)) return [(n[0] + n[2]) / 2, (n[1] + n[3]) / 2];
  return null;
}

function regions(m: Meeting): string {
  if (Array.isArray(m.regions)) return m.regions.map(text).join(" > ");
  return [m.region, m.sub_region].map(text).filter(Boolean).join(" > ");
}

// Each check returns [live, ours] when they differ in a way that matters, or null.
const checks: Record<string, (live: Meeting, ours: Meeting) => [string, string] | null> = {
  name: (l, o) => (text(l.name) === text(o.name) ? null : [text(l.name), text(o.name)]),
  day: (l, o) => (l.day === o.day ? null : [text(l.day), text(o.day)]),
  time: (l, o) => (text(l.time) === text(o.time) ? null : [text(l.time), text(o.time)]),
  end_time: (l, o) => (text(l.end_time) === text(o.end_time) ? null : [text(l.end_time), text(o.end_time)]),
  types: (l, o) => {
    // The import adds English to meetings with no language, so do the same to the live side.
    const a = withDefaultLanguage((l.types as string[]) ?? []).filter((t) => !DERIVED_TYPES.has(t)).sort().join(",");
    const b = ((o.types as string[]) ?? []).filter((t) => !DERIVED_TYPES.has(t)).sort().join(",");
    return a === b ? null : [a, b];
  },
  "types (TC)": (l, o) => {
    const a = ((l.types as string[]) ?? []).includes("TC");
    const b = ((o.types as string[]) ?? []).includes("TC");
    return a === b ? null : [String(a), String(b)];
  },
  location: (l, o) => {
    const a = text(l.location) || "(none)";
    const b = text(o.location) || "(none)";
    return a.toLowerCase() === b.toLowerCase() ? null : [a, b];
  },
  formatted_address: (l, o) => (lower(l.formatted_address) === lower(o.formatted_address) ? null : [text(l.formatted_address), text(o.formatted_address)]),
  coordinates: (l, o) => {
    const a = coords(l);
    const b = coords(o);
    if (!a && !b) return null;
    if (a && b && Math.abs(a[0] - b[0]) < 0.0005 && Math.abs(a[1] - b[1]) < 0.0005) return null; // ~50 m
    return [a?.join(",") ?? "", b?.join(",") ?? ""];
  },
  regions: (l, o) => (regions(l).replace(/\s*>\s*/g, " > ") === regions(o) ? null : [regions(l), regions(o)]),
  group: (l, o) => (lower(l.group) === lower(o.group) ? null : [text(l.group) || "(none)", text(o.group) || "(none)"]),
  notes: (l, o) => {
    if (isEmptyNote(l.notes) && isEmptyNote(o.notes)) return null;
    return text(l.notes) === text(o.notes) ? null : [text(l.notes), text(o.notes)];
  },
  ...Object.fromEntries(
    ["conference_url", "conference_url_notes", "conference_phone", "conference_phone_notes", "website", "email", "venmo", "paypal"].map((key) => [
      key,
      (l: Meeting, o: Meeting): [string, string] | null => {
        if (isEmptyNote(l[key]) && isEmptyNote(o[key])) return null;
        return lower(l[key]) === lower(o[key]) ? null : [text(l[key]), text(o[key])];
      },
    ]),
  ),
};

async function load(src: string): Promise<Meeting[]> {
  if (/^https?:/.test(src)) {
    const res = await fetch(src);
    if (!res.ok) throw new Error(`Could not fetch ${src} (${res.status})`);
    return res.json();
  }
  return JSON.parse(fs.readFileSync(src, "utf8"));
}

async function main() {
  const live = await load(source);
  const ours = buildFeed() as Meeting[];
  const liveBySlug = new Map(live.map((m) => [text(m.slug), m]));
  const oursBySlug = new Map(ours.map((m) => [text(m.slug), m]));

  console.log(`Live: ${live.length} meetings (${source})`);
  console.log(`Ours: ${ours.length} meetings\n`);

  const onlyLive = [...liveBySlug.keys()].filter((s) => !oursBySlug.has(s));
  const onlyOurs = [...oursBySlug.keys()].filter((s) => !liveBySlug.has(s));
  if (onlyLive.length) console.log(`Only in the live list (${onlyLive.length}): ${onlyLive.join(", ")}\n`);
  if (onlyOurs.length) console.log(`Only in this database (${onlyOurs.length}): ${onlyOurs.join(", ")}\n`);

  const diffs: Record<string, { slug: string; live: string; ours: string }[]> = {};
  let identical = 0;
  for (const [slug, l] of liveBySlug) {
    const o = oursBySlug.get(slug);
    if (!o) continue;
    let same = true;
    for (const [field, check] of Object.entries(checks)) {
      const d = check(l, o);
      if (d) {
        same = false;
        (diffs[field] ??= []).push({ slug, live: d[0], ours: d[1] });
      }
    }
    if (same) identical++;
  }

  const matched = live.length - onlyLive.length;
  console.log(`${identical} of ${matched} matched meetings are identical (ignoring whitespace, case and derived types).\n`);
  for (const [field, list] of Object.entries(diffs).sort((a, b) => b[1].length - a[1].length)) {
    console.log(`## ${field}: ${list.length} different`);
    // Group identical changes so repeated normalizations read as one line.
    const grouped = new Map<string, string[]>();
    for (const d of list) {
      const key = `"${d.live}" → "${d.ours}"`;
      grouped.set(key, [...(grouped.get(key) ?? []), d.slug]);
    }
    const entries = [...grouped.entries()].sort((a, b) => b[1].length - a[1].length);
    for (const [change, slugs] of entries.slice(0, EXAMPLES)) {
      const shown = change.length > 220 ? `${change.slice(0, 220)}…` : change;
      console.log(`  - ${shown}  (${slugs.length}: ${slugs.slice(0, 3).join(", ")}${slugs.length > 3 ? ", …" : ""})`);
    }
    if (entries.length > EXAMPLES) console.log(`  … ${entries.length - EXAMPLES} more distinct changes (use --all)`);
    console.log();
  }
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
