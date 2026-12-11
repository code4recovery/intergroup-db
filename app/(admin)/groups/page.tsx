import type { Metadata } from "next";
import Link from "next/link";
import { sql } from "drizzle-orm";
import { requireUser } from "@/lib/auth";
import { db, schema } from "@/lib/db";
import { pageOf, pageOfIds } from "@/lib/paging";
import { isArchived } from "@/lib/format";
import { InfiniteRows } from "@/components/infinite-rows";
import { AutoSubmitForm } from "@/components/auto-submit-form";
import { SearchInput } from "@/components/search-input";

// Admin pages read the session and live data on every request.
export const instant = false;

export const metadata: Metadata = { title: "Groups" };

/**
 * Groups whose name contains `query`, with meeting and contact counts. A group is archived when it
 * has meetings and all of them are archived; without a search those are left out.
 */
function findGroups(query: string) {
  return db
    .select({
      group: schema.groups,
      meetings: sql<number>`(select count(*) from meetings m where m.group_id = "groups"."id" and m.archived_at is null)`,
      allMeetings: sql<number>`(select count(*) from meetings m where m.group_id = "groups"."id")`,
      contacts: sql<number>`(select count(*) from contacts c where c.group_id = "groups"."id")`,
    })
    .from(schema.groups)
    .orderBy(schema.groups.name)
    .all()
    .map((row) => ({ ...row, archived: isArchived(row.allMeetings, row.meetings) }))
    .filter((g) => (query ? g.group.name.toLowerCase().includes(query) : !g.archived));
}

function GroupRow({ row: { group, meetings, contacts, archived } }: { row: ReturnType<typeof findGroups>[number] }) {
  return (
    <tr>
      <td>
        <Link className="link row-link font-semibold" href={`/groups/${group.id}`}>
          {group.name}
        </Link>
        {archived && <span className="badge ml-2">Archived</span>}
      </td>
      <td className="tabular-nums">{meetings}</td>
      <td className="tabular-nums">{contacts}</td>
      <td className="font-mono text-sm text-stone-900 tabular-nums">{group.intergroupId ?? <span className="font-sans text-stone-400">—</span>}</td>
      <td className="font-mono text-sm text-stone-900 tabular-nums">{group.areaId ?? <span className="font-sans text-stone-400">—</span>}</td>
    </tr>
  );
}

export default async function GroupsPage({ searchParams }: PageProps<"/groups">) {
  await requireUser();
  const { q } = await searchParams;
  const search = typeof q === "string" ? q.trim() : "";
  const query = search.toLowerCase();
  const groups = findGroups(query);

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
        <Link href="/groups/new" className="btn btn-primary">
          Add group
        </Link>
      </div>
      {/* Keyed by the search so the box resets when the URL changes (e.g. clicking Groups in the menu). */}
      <AutoSubmitForm key={search} action="/groups" className="max-w-sm">
        <SearchInput defaultValue={search} placeholder="Search groups" label="Search" />
      </AutoSubmitForm>
      <div className="card overflow-x-auto p-0">
        <table className="table">
          <thead>
            <tr>
              <th>Name</th>
              <th>Meetings</th>
              <th>Contacts</th>
              <th>Intergroup ID</th>
              <th>GSO / Area service number</th>
            </tr>
          </thead>
          <InfiniteRows key={query} next={first.next} loadMore={loadMore} colSpan={5}>
            {first.rows}
          </InfiniteRows>
        </table>
      </div>
    </div>
  );
}
