import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { eq } from "drizzle-orm";
import { requireEditor } from "@/lib/auth";
import { db, schema } from "@/lib/db";
import { dayName, formatTime } from "@/lib/format";
import { listRegions } from "@/lib/regions";
import { LocationForm } from "@/components/location-form";
import { Panel } from "@/components/panel";
import { HistoryList } from "@/components/history-list";
import { saveLocationAction } from "../actions";

// Admin pages read the session and live data on every request.
export const instant = false;

export const metadata: Metadata = { title: "Location" };

export default async function LocationPage({ params }: PageProps<"/locations/[id]">) {
  await requireEditor();
  const id = Number((await params).id);
  const location = db.select().from(schema.locations).where(eq(schema.locations.id, id)).get();
  if (!location) notFound();
  const meetings = db
    .select({ m: schema.meetings, group: schema.groups })
    .from(schema.meetings)
    .leftJoin(schema.groups, eq(schema.groups.id, schema.meetings.groupId))
    .where(eq(schema.meetings.locationId, id))
    .all()
    .sort((a, b) => (a.m.day ?? 7) - (b.m.day ?? 7) || (a.m.time ?? "").localeCompare(b.m.time ?? ""));

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_20rem]">
      <div className="space-y-4">
        <Link href="/locations" className="text-sm text-stone-500 hover:underline">
          ← Locations
        </Link>
        <h1>{location.name ?? location.formattedAddress}</h1>
        <p className="text-sm text-stone-600">Changes here apply to all {meetings.length} meetings at this location.</p>
        <LocationForm key={location.updatedAt} action={saveLocationAction.bind(null, id)} defaults={location} regions={listRegions()} />
        <Panel title="Meetings" count={meetings.length} bodyClassName="">
          <table className="table">
            <thead>
              <tr>
                <th>Day</th>
                <th>Time</th>
                <th>Name</th>
                <th>Group</th>
              </tr>
            </thead>
            <tbody>
              {meetings.map(({ m, group }) => (
                <tr key={m.id} className={m.archivedAt ? "opacity-50" : ""}>
                  <td className="whitespace-nowrap">{dayName(m.day)}</td>
                  <td className="whitespace-nowrap tabular-nums">{formatTime(m.time)}</td>
                  <td>
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      <Link className="link row-link font-semibold" href={`/meetings/${m.id}`}>
                        {m.name}
                      </Link>
                      {m.types.includes("W") && <span className="badge">Women</span>}
                      {m.types.includes("M") && <span className="badge">Men</span>}
                      {m.archivedAt && <span className="badge">Archived</span>}
                    </div>
                  </td>
                  <td className="text-stone-600">{group?.name}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Panel>
      </div>
      <aside className="h-fit">
        <Panel title="History" compact>
          <HistoryList entityType="location" entityId={id} />
        </Panel>
      </aside>
    </div>
  );
}
