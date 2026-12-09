import type { Metadata } from "next";
import Link from "next/link";
import { eq } from "drizzle-orm";
import { requireUser } from "@/lib/auth";
import { db, schema } from "@/lib/db";
import { DAYS, dayName, formatTime } from "@/lib/format";
import { MEETING_TYPES } from "@/lib/meeting-types";
import { listRegions } from "@/lib/regions";
import { AutoSubmitForm } from "@/components/auto-submit-form";
import { SearchInput } from "@/components/search-input";
import { InfiniteRows } from "@/components/infinite-rows";
import { pageOf, pageOfIds } from "@/lib/paging";

// Admin pages read the session and live data on every request.
export const instant = false;

export const metadata: Metadata = { title: "Meetings" };

type SearchParams = Awaited<PageProps<"/meetings">["searchParams"]>;

/** All meetings, and those matching the filters in the URL, in day/time/name order. */
function findMeetings(params: SearchParams) {
  const get = (k: string) => (typeof params[k] === "string" ? (params[k] as string) : "");
  const q = get("q").toLowerCase();
  const day = get("day");
  const region = get("region");
  const type = get("type");
  const archived = get("archived") === "1";

  const regions = listRegions();
  const regionLabel = new Map(regions.map((r) => [r.id, r.label]));
  const selectedRegion = regions.find((r) => String(r.id) === region);

  const all = db
    .select({ meeting: schema.meetings, location: schema.locations, group: schema.groups })
    .from(schema.meetings)
    .leftJoin(schema.locations, eq(schema.locations.id, schema.meetings.locationId))
    .leftJoin(schema.groups, eq(schema.groups.id, schema.meetings.groupId))
    .all();

  const rows = all
    .filter(({ meeting, location, group: g }) => {
      if (archived !== Boolean(meeting.archivedAt)) return false;
      if (day !== "" && String(meeting.day) !== day) return false;
      if (type && !meeting.types.includes(type)) return false;
      if (selectedRegion) {
        const label = regionLabel.get((location ? location.regionId : meeting.regionId) ?? -1) ?? "";
        if (label !== selectedRegion.label && !label.startsWith(`${selectedRegion.label} > `)) return false;
      }
      if (q) {
        const haystack = [meeting.name, meeting.slug, meeting.notes, location?.name, location?.formattedAddress, meeting.approximateAddress, g?.name]
          .join(" ")
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    })
    .sort(
      (a, b) =>
        (a.meeting.day ?? 7) - (b.meeting.day ?? 7) ||
        (a.meeting.time ?? "").localeCompare(b.meeting.time ?? "") ||
        a.meeting.name.localeCompare(b.meeting.name),
    );

  return { all, rows };
}

type MeetingListRow = ReturnType<typeof findMeetings>["rows"][number];

function MeetingRow({ row: { meeting, location, group: g } }: { row: MeetingListRow }) {
  return (
    <tr>
      <td className="whitespace-nowrap">{dayName(meeting.day)}</td>
      <td className="whitespace-nowrap tabular-nums">{formatTime(meeting.time)}</td>
      <td>
        {/* gap (not margin) so a badge that wraps to the next line isn't indented */}
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <Link className="row-link font-semibold text-primary-text" href={`/meetings/${meeting.id}`}>
            {meeting.name}
          </Link>
          {meeting.types.includes("W") && <span className="badge">Women</span>}
          {meeting.types.includes("M") && <span className="badge">Men</span>}
        </div>
      </td>
      <td>
        {location ? (
          <>
            <div>{location.name ?? location.formattedAddress}</div>
            {location.name && <div className="text-xs text-stone-500">{location.formattedAddress}</div>}
          </>
        ) : (
          <>
            <div>Online</div>
            {meeting.approximateAddress && <div className="text-xs text-stone-500">{meeting.approximateAddress}</div>}
          </>
        )}
      </td>
      <td className="text-stone-600">{g?.name ?? <span className="text-stone-400">—</span>}</td>
    </tr>
  );
}

export default async function MeetingsPage({ searchParams }: PageProps<"/meetings">) {
  await requireUser();
  const params = await searchParams;
  const get = (k: string) => (typeof params[k] === "string" ? (params[k] as string) : "");
  const day = get("day");
  const region = get("region");
  const type = get("type");
  const archived = get("archived") === "1";

  const regions = listRegions();
  const { all, rows } = findMeetings(params);

  // Only offer types that at least one meeting uses (plus the current choice, if any).
  const typesInUse = new Set(all.flatMap(({ meeting }) => meeting.types));
  if (type) typesInUse.add(type);
  const typeOptions = [...typesInUse]
    .filter((code) => code in MEETING_TYPES)
    .map((code) => [code, MEETING_TYPES[code]] as const)
    .sort((a, b) => a[1].localeCompare(b[1]));

  // Later pages show the meetings that matched when the page loaded, in the same order.
  const ids = rows.map((row) => row.meeting.id);
  async function loadMore(offset: number) {
    "use server";
    await requireUser();
    return pageOfIds(ids, offset, findMeetings(params).all, (row) => row.meeting.id, (row) => <MeetingRow key={row.meeting.id} row={row} />);
  }
  const first = pageOf(rows, 0, (row) => <MeetingRow key={row.meeting.id} row={row} />);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1>
          {archived ? "Archived meetings" : "Meetings"} <span className="font-normal text-stone-500">({rows.length})</span>
        </h1>
        <Link href="/meetings/new" className="btn btn-primary">
          Add meeting
        </Link>
      </div>

      {/* Keyed by the filters so the fields reset when the URL changes (e.g. clicking Meetings in the menu). */}
      <AutoSubmitForm key={JSON.stringify(params)} action="/meetings" className="flex flex-wrap items-end gap-3">
        <div className="min-w-48 flex-1">
          <label className="label" htmlFor="q">Search</label>
          <SearchInput defaultValue={get("q")} placeholder="Name, location, address, group…" />
        </div>
        <div>
          <label className="label" htmlFor="day">Day</label>
          <select id="day" name="day" defaultValue={day} className="input">
            <option value="">Any day</option>
            {DAYS.map((d, i) => (
              <option key={d} value={i}>{d}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="label" htmlFor="region">Region</label>
          <select id="region" name="region" defaultValue={region} className="input">
            <option value="">Anywhere</option>
            {regions.map((r) => (
              <option key={r.id} value={r.id}>{r.label}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="label" htmlFor="type">Type</label>
          <select id="type" name="type" defaultValue={type} className="input">
            <option value="">Any type</option>
            {typeOptions.map(([code, label]) => (
              <option key={code} value={code}>{label}</option>
            ))}
          </select>
        </div>
        <label className="flex items-center gap-1.5 pb-2 text-sm">
          <input type="checkbox" name="archived" value="1" defaultChecked={archived} /> Archived
        </label>
      </AutoSubmitForm>

      <div className="card overflow-x-auto p-0">
        <table className="table">
          <thead>
            <tr>
              <th>Day</th>
              <th>Time</th>
              <th>Name</th>
              <th>Location</th>
              <th>Group</th>
            </tr>
          </thead>
          <InfiniteRows key={JSON.stringify(params)} next={first.next} loadMore={loadMore} colSpan={5}>
            {first.rows}
          </InfiniteRows>
        </table>
      </div>
    </div>
  );
}
