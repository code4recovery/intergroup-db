import type { Metadata } from "next";
import Link from "next/link";
import { sql } from "drizzle-orm";
import { requireUser } from "@/lib/auth";
import { db, schema } from "@/lib/db";
import { listRegions } from "@/lib/regions";
import { pageOf, pageOfIds } from "@/lib/paging";
import { InfiniteRows } from "@/components/infinite-rows";
import { AutoSubmitForm } from "@/components/auto-submit-form";
import { SearchInput } from "@/components/search-input";

// Admin pages read the session and live data on every request.
export const instant = false;

export const metadata: Metadata = { title: "Locations" };

/** Locations whose name or address contains `query`, with region names and meeting counts. */
function findLocations(query: string) {
  const regions = new Map(listRegions().map((r) => [r.id, r.label]));
  return db
    .select({
      location: schema.locations,
      meetings: sql<number>`(select count(*) from meetings m where m.location_id = "locations"."id" and m.archived_at is null)`,
    })
    .from(schema.locations)
    .all()
    .filter(({ location: l }) => !query || `${l.name} ${l.formattedAddress}`.toLowerCase().includes(query))
    .sort((a, b) => (a.location.name ?? a.location.formattedAddress).localeCompare(b.location.name ?? b.location.formattedAddress))
    .map((row) => ({ ...row, region: regions.get(row.location.regionId ?? -1) ?? null }));
}

function LocationRow({ row: { location, meetings, region } }: { row: ReturnType<typeof findLocations>[number] }) {
  return (
    <tr>
      <td>
        <Link className="link row-link font-semibold" href={`/locations/${location.id}`}>
          {location.name ?? <span className="italic text-stone-500">No name</span>}
        </Link>
        {location.latitude == null && <span className="badge ml-2 bg-amber-100 text-amber-900">no pin</span>}
      </td>
      <td className="text-stone-600">{location.formattedAddress}</td>
      <td className="text-stone-600">{region ?? "—"}</td>
      <td className="tabular-nums">{meetings}</td>
    </tr>
  );
}

export default async function LocationsPage({ searchParams }: PageProps<"/locations">) {
  await requireUser();
  const { q } = await searchParams;
  const search = typeof q === "string" ? q.trim() : "";
  const query = search.toLowerCase();
  const rows = findLocations(query);

  const ids = rows.map((row) => row.location.id);
  async function loadMore(offset: number) {
    "use server";
    await requireUser();
    return pageOfIds(ids, offset, findLocations(""), (row) => row.location.id, (row) => <LocationRow key={row.location.id} row={row} />);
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
              <th>Address</th>
              <th>Region</th>
              <th>Meetings</th>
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
