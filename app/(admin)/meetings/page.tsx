import type { Metadata } from "next";
import Link from "next/link";
import { eq } from "drizzle-orm";
import { requireEditor } from "@/lib/auth";
import { db, schema } from "@/lib/db";
import { DAYS, dayName, formatTime } from "@/lib/format";
import { MEETING_TYPES } from "@/lib/meeting-types";
import { listRegions } from "@/lib/regions";
import { AutoSubmitForm } from "@/components/auto-submit-form";
import { SearchInput } from "@/components/search-input";
import { InfiniteRows } from "@/components/infinite-rows";
import { pageOf, pageOfIds } from "@/lib/paging";
import { matchesSearch, searchWords } from "@/lib/search";

// Admin pages read the session and live data on every request.
export const instant = false;

export const metadata: Metadata = { title: "Meetings" };

type SearchParams = Awaited<PageProps<"/meetings">["searchParams"]>;

/** Day names and their short forms, by day number: a search word that names a day matches only that day's meetings. */
const DAY_WORDS: Record<string, number> = Object.fromEntries(
  DAYS.flatMap((day, i) => {
    const name = day.toLowerCase();
    const short = name.slice(0, 3);
    const extra = { tue: ["tues"], thu: ["thur", "thurs"] }[short] ?? [];
    return [name, short, ...extra].map((word) => [word, i]);
  }),
);

/** Times of day a search can name, by start time ("HH:MM", 24h): each word matches only these meetings. */
const TIMES_OF_DAY: Record<string, (time: string) => boolean> = {
  morning: (t) => t < "12:00",
  noon: (t) => t === "12:00",
  afternoon: (t) => t > "12:00" && t < "16:00",
  evening: (t) => t >= "16:00" && t < "19:00",
  night: (t) => t >= "19:00",
};

/**
 * All meetings, and those to list, in day/time/name order: without a search, the ones that aren't
 * archived; with one, every match, archived or not. Besides the name, location, address and group
 * (with its service number and intergroup ID), the search knows each meeting's day, time, region (and the regions it's in), type names and
 * "online". Words of type names match whole words only, so "men" finds Men meetings but not "Mental".
 * Day names ("monday", "mon") match the meeting's day only, not words in its name or notes; several
 * days match any of them. "morning", "noon", "afternoon", "evening" and "night" match by start time only.
 */
function findMeetings(params: SearchParams) {
  const query = typeof params.q === "string" ? params.q : "";
  const timeWords = searchWords(query).filter((word) => word in TIMES_OF_DAY);
  const days = new Set(searchWords(query).flatMap((word) => (word in DAY_WORDS ? [DAY_WORDS[word]] : [])));
  // The rest of the query is matched as text.
  const q = searchWords(query)
    .filter((word) => !(word in TIMES_OF_DAY) && !(word in DAY_WORDS))
    .join(" ");
  const regionPathById = new Map(listRegions().map((r) => [r.id, r.path]));
  // Words of type names ("men", "open", "speaker"…) match whole words only.
  const typeWords = new Set(Object.values(MEETING_TYPES).flatMap(searchWords));

  const all = db
    .select({ meeting: schema.meetings, location: schema.locations, group: schema.groups })
    .from(schema.meetings)
    .leftJoin(schema.locations, eq(schema.locations.id, schema.meetings.locationId))
    .leftJoin(schema.groups, eq(schema.groups.id, schema.meetings.groupId))
    .all();

  const rows = all
    .filter(({ meeting, location, group: g }) => {
      if (!searchWords(query).length) return !meeting.archivedAt;
      if (days.size && (meeting.day == null || !days.has(meeting.day))) return false;
      if (!timeWords.every((word) => meeting.time && TIMES_OF_DAY[word](meeting.time))) return false;
      const words = searchWords(
        [
          meeting.name,
          meeting.slug,
          meeting.notes,
          location?.name,
          location?.formattedAddress,
          meeting.approximateAddress,
          g?.name,
          // The group's IDs, also without leading zeros or letters, so "43294" finds 000043294
          // and "70951" finds id70951.
          g?.areaId,
          g?.areaId?.replace(/^0+/, ""),
          g?.intergroupId,
          g?.intergroupId?.replace(/^\D+/, ""),
          dayName(meeting.day),
          formatTime(meeting.time),
          ...(regionPathById.get((location ? location.regionId : meeting.regionId) ?? -1) ?? []),
          ...meeting.types.map((code) => MEETING_TYPES[code]),
          location ? "" : "online",
        ].join(" "),
      );
      return matchesSearch(words, q, typeWords);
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
      {/* Phones get one column with the day over the time; wider screens get two. */}
      <td className="whitespace-nowrap md:hidden">
        {dayName(meeting.day)}
        <div className="tabular-nums text-stone-600">{formatTime(meeting.time)}</div>
      </td>
      <td className="hidden whitespace-nowrap md:table-cell">{dayName(meeting.day)}</td>
      <td className="hidden whitespace-nowrap tabular-nums md:table-cell">{formatTime(meeting.time)}</td>
      <td>
        {/* gap (not margin) so a badge that wraps to the next line isn't indented */}
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <Link className="row-link font-semibold text-primary-text" href={`/meetings/${meeting.id}`}>
            {meeting.name}
          </Link>
          {meeting.types.includes("W") && <span className="badge">Women</span>}
          {meeting.types.includes("M") && <span className="badge">Men</span>}
          {meeting.archivedAt && <span className="badge">Archived</span>}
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
  await requireEditor();
  const params = await searchParams;
  const q = typeof params.q === "string" ? params.q : "";
  const { rows } = findMeetings(params);

  // Later pages show the meetings that matched when the page loaded, in the same order.
  const ids = rows.map((row) => row.meeting.id);
  async function loadMore(offset: number) {
    "use server";
    await requireEditor();
    return pageOfIds(ids, offset, findMeetings(params).all, (row) => row.meeting.id, (row) => <MeetingRow key={row.meeting.id} row={row} />);
  }
  const first = pageOf(rows, 0, (row) => <MeetingRow key={row.meeting.id} row={row} />);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1>
          Meetings <span className="font-normal text-stone-500">({rows.length})</span>
        </h1>
        <Link href="/meetings/new" className="btn btn-primary">
          Add meeting
        </Link>
      </div>

      {/* Keyed by the search so the field resets when the URL changes (e.g. clicking Meetings in the menu). */}
      <AutoSubmitForm key={JSON.stringify(params)} action="/meetings" className="max-w-sm">
        <SearchInput defaultValue={q} placeholder="Name, day, region, type, location, ID…" label="Search" />
      </AutoSubmitForm>

      <div className="card overflow-x-auto p-0">
        <table className="table">
          <thead>
            <tr>
              <th className="md:hidden">When</th>
              <th className="hidden md:table-cell">Day</th>
              <th className="hidden md:table-cell">Time</th>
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
