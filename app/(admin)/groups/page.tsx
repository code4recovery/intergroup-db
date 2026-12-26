import type { Metadata } from "next";
import Link from "next/link";
import { sql } from "drizzle-orm";
import { canEdit } from "@/lib/roles";
import { requireUser } from "@/lib/auth";
import { db, schema } from "@/lib/db";
import { pageOf, pageOfIds } from "@/lib/paging";
import { formatDate, isArchived } from "@/lib/format";
import { groupSortParams, nextGroupSort, readGroupSort, sortGroups, type GroupSortKey } from "@/lib/group-sort";
import { SortHeading } from "@/components/sort-heading";
import { InfiniteRows } from "@/components/infinite-rows";
import { AutoSubmitForm } from "@/components/auto-submit-form";
import { SearchInput } from "@/components/search-input";

// Admin pages read the session and live data on every request.
export const instant = false;

export const metadata: Metadata = { title: "Groups" };

/** Area record columns the search looks in, besides the group's name and IDs. */
const AREA_SEARCH_FIELDS = [
  "Group Name",
  "FNV",
  "Group Location",
  "Group Address",
  "Group City",
  "Group Zip",
  "District",
  "Sub District",
];

/** What a group's search matches against, lowercased. */
function searchText(group: typeof schema.groups.$inferSelect) {
  const area = group.areaRecord ?? {};
  return [group.name, group.intergroupId, group.areaId, ...AREA_SEARCH_FIELDS.map((key) => area[key])]
    .filter((value) => typeof value === "string" || typeof value === "number")
    .join(" ")
    .toLowerCase();
}

/**
 * Groups where every word of `query` appears in the name, IDs or Area record (FNV, address, city,
 * ZIP...), with meeting and contact counts and the last visit. A group is archived when it has meetings and all of them
 * are archived; without a search those are left out.
 */
function findGroups(query: string) {
  const words = query.split(/\s+/).filter(Boolean);
  return db
    .select({
      group: schema.groups,
      meetings: sql<number>`(select count(*) from meetings m where m.group_id = "groups"."id" and m.archived_at is null)`,
      allMeetings: sql<number>`(select count(*) from meetings m where m.group_id = "groups"."id")`,
      contacts: sql<number>`(select count(*) from contacts c where c.group_id = "groups"."id")`,
      lastVisit: sql<string | null>`(select max(v.visited_on) from visits v where v.group_id = "groups"."id")`,
    })
    .from(schema.groups)
    .orderBy(schema.groups.name)
    .all()
    .map((row) => ({ ...row, archived: isArchived(row.allMeetings, row.meetings) }))
    .filter((g) => {
      if (!words.length) return !g.archived;
      const text = searchText(g.group);
      return words.every((word) => text.includes(word));
    });
}

function GroupRow({ row: { group, meetings, contacts, lastVisit, archived } }: { row: ReturnType<typeof findGroups>[number] }) {
  return (
    <tr>
      <td>
        <Link className="link row-link font-semibold" href={`/groups/${group.id}`}>
          {group.name}
        </Link>
        {archived && <span className="badge ml-2">Archived</span>}
      </td>
      <td className="text-center tabular-nums">{meetings}</td>
      <td className="text-center tabular-nums">{contacts}</td>
      <td className="text-center whitespace-nowrap">{lastVisit ? formatDate(lastVisit) : <span className="text-stone-400">—</span>}</td>
      <td className="text-center font-mono text-sm text-stone-900 tabular-nums">{group.intergroupId ?? <span className="font-sans text-stone-400">—</span>}</td>
      <td className="text-center font-mono text-sm text-stone-900 tabular-nums">{group.areaId ?? <span className="font-sans text-stone-400">—</span>}</td>
    </tr>
  );
}

export default async function GroupsPage({ searchParams }: PageProps<"/groups">) {
  const user = await requireUser();
  const { q, sort: sortParam, dir } = await searchParams;
  const search = typeof q === "string" ? q.trim() : "";
  const query = search.toLowerCase();
  const sort = readGroupSort(sortParam, dir);
  const groups = sortGroups(findGroups(query), sort);
  // A column heading's link and state; it keeps the search.
  const heading = (key: GroupSortKey) => {
    const params = new URLSearchParams({ ...(search ? { q: search } : {}), ...groupSortParams(nextGroupSort(sort, key)) }).toString();
    return { href: params ? `/groups?${params}` : "/groups", sorted: sort.key === key ? sort.dir : undefined };
  };

  const ids = groups.map((row) => row.group.id);
  async function loadMore(offset: number) {
    "use server";
    await requireUser();
    // Look rows up among the same results: a search's results can include archived ones.
    return pageOfIds(ids, offset, findGroups(query), (row) => row.group.id, (row) => <GroupRow key={row.group.id} row={row} />);
  }
  const first = pageOf(groups, 0, (row) => <GroupRow key={row.group.id} row={row} />);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1>
          Groups <span className="font-normal text-stone-500">({groups.length})</span>
        </h1>
        {canEdit(user) && (
          <Link href="/groups/new" className="btn btn-primary">
            Add group
          </Link>
        )}
      </div>
      {/* Keyed by the search so the box resets when the URL changes (e.g. clicking Groups in the menu). */}
      <AutoSubmitForm key={search} action="/groups" className="max-w-sm">
        <SearchInput defaultValue={search} placeholder="Search name, ID, FNV, address or city" label="Search" />
        {/* Searching keeps the sort. */}
        {Object.entries(groupSortParams(sort)).map(([name, value]) => (
          <input key={name} type="hidden" name={name} value={value} />
        ))}
      </AutoSubmitForm>
      <div className="card overflow-x-auto p-0">
        <table className="table">
          <thead>
            <tr>
              <SortHeading {...heading("name")}>Name</SortHeading>
              <SortHeading {...heading("meetings")} className="text-center">Meetings</SortHeading>
              <SortHeading {...heading("contacts")} className="text-center">Contacts</SortHeading>
              <SortHeading {...heading("visit")} className="text-center">Last visit</SortHeading>
              <th className="text-center">Intergroup ID</th>
              <th className="text-center">GSO / Area service number</th>
            </tr>
          </thead>
          <InfiniteRows key={JSON.stringify([query, sort])} next={first.next} loadMore={loadMore} colSpan={6}>
            {first.rows}
          </InfiniteRows>
        </table>
      </div>
    </div>
  );
}
