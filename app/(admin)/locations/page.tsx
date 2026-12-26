import type { Metadata } from "next";
import Link from "next/link";
import { sql } from "drizzle-orm";
import { requireEditor } from "@/lib/auth";
import { db, schema } from "@/lib/db";
import { listRegions } from "@/lib/regions";
import { pageOf, pageOfIds } from "@/lib/paging";
import { isArchived } from "@/lib/format";
import { InfiniteRows } from "@/components/infinite-rows";
import { AutoSubmitForm } from "@/components/auto-submit-form";
import { SearchInput } from "@/components/search-input";

// Admin pages read the session and live data on every request.
export const instant = false;

export const metadata: Metadata = { title: "Locations" };

/**
 * Locations whose name or address contains `query`, with region names and meeting counts. A location
 * is archived when it has meetings and all of them are archived; without a search those are left out.
 */
function findLocations(query: string) {
  const regions = new Map(listRegions().map((r) => [r.id, r.label]));
  return db
    .select({
      location: schema.locations,
      meetings: sql<number>`(select count(*) from meetings m where m.location_id = "locations"."id" and m.archived_at is null)`,
      allMeetings: sql<number>`(select count(*) from meetings m where m.location_id = "locations"."id")`,
    })
    .from(schema.locations)
    .all()
    .map((row) => ({ ...row, archived: isArchived(row.allMeetings, row.meetings) }))
    .filter(({ location: l, archived }) => (query ? `${l.name} ${l.formattedAddress}`.toLowerCase().includes(query) : !archived))
    .sort((a, b) => (a.location.name ?? a.location.formattedAddress).localeCompare(b.location.name ?? b.location.formattedAddress))
    .map((row) => ({ ...row, region: regions.get(row.location.regionId ?? -1) ?? null }));
}

function LocationRow({ row: { location, meetings, region, archived } }: { row: ReturnType<typeof findLocations>[number] }) {
  return (
    <tr>
      <td>
        <Link className="link row-link font-semibold" href={`/locations/${location.id}`}>
          {location.name ?? <span className="italic text-stone-500">No name</span>}
        </Link>
        {location.latitude == null && <span className="badge ml-2 bg-amber-100 text-amber-900">no pin</span>}
        {archived && <span className="badge ml-2">Archived</span>}
      </td>
      <td className="text-center tabular-nums">{meetings}</td>
      <td className="text-stone-600">{location.formattedAddress}</td>
      <td className="text-stone-600">{region ?? "—"}</td>
    </tr>
  );
}

export default async function LocationsPage({ searchParams }: PageProps<"/locations">) {
  await requireEditor();
  const { q } = await searchParams;
  const search = typeof q === "string" ? q.trim() : "";
  const query = search.toLowerCase();
  const rows = findLocations(query);

  const ids = rows.map((row) => row.location.id);
  async function loadMore(offset: number) {
    "use server";
    await requireEditor();
    // Look rows up among the same results: a search's results can include archived ones.
    return pageOfIds(ids, offset, findLocations(query), (row) => row.location.id, (row) => <LocationRow key={row.location.id} row={row} />);
  }
  const first = pageOf(rows, 0, (row) => <LocationRow key={row.location.id} row={row} />);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1>
          Locations <span className="font-normal text-stone-500">({rows.length})</span>
        </h1>
        <Link href="/locations/new" className="btn btn-primary">
          Add location
        </Link>
      </div>
      {/* Keyed by the search so the box resets when the URL changes (e.g. clicking Locations in the menu). */}
      <AutoSubmitForm key={search} action="/locations" className="max-w-sm">
        <SearchInput defaultValue={search} placeholder="Search name or address" label="Search" />
      </AutoSubmitForm>
      <div className="card overflow-x-auto p-0">
        <table className="table">
          <thead>
            <tr>
              <th>Name</th>
              <th className="text-center">Meetings</th>
              <th>Address</th>
              <th>Region</th>
            </tr>
          </thead>
          <InfiniteRows key={query} next={first.next} loadMore={loadMore} colSpan={4}>
            {first.rows}
          </InfiniteRows>
        </table>
      </div>
    </div>
  );
}
