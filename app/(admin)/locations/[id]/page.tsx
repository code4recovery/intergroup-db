import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { eq } from "drizzle-orm";
import { requireUser } from "@/lib/auth";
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
  await requireUser();
  const id = Number((await params).id);
  const location = db.select().from(schema.locations).where(eq(schema.locations.id, id)).get();
  if (!location) notFound();
  const meetings = db
    .select()
    .from(schema.meetings)
    .where(eq(schema.meetings.locationId, id))
    .all()
    .sort((a, b) => (a.day ?? 7) - (b.day ?? 7) || (a.time ?? "").localeCompare(b.time ?? ""));

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_20rem]">
      <div className="space-y-4">
        <Link href="/locations" className="text-sm text-stone-500 hover:underline">
          ← Locations
        </Link>
        <h1>{location.name ?? location.formattedAddress}</h1>
        <p className="text-sm text-stone-600">Changes here apply to all {meetings.length} meetings at this location.</p>
        <LocationForm key={location.updatedAt} action={saveLocationAction.bind(null, id)} defaults={location} regions={listRegions()} />
        <section className="card p-0">
          <h2 className="p-4 pb-2">Meetings here</h2>
          <table className="table">
            <tbody>
              {meetings.map((m) => (
                <tr key={m.id} className={m.archivedAt ? "opacity-50" : ""}>
                  <td className="whitespace-nowrap">{dayName(m.day)}</td>
                  <td className="whitespace-nowrap tabular-nums">{formatTime(m.time)}</td>
                  <td>
                    <Link className="link row-link font-semibold" href={`/meetings/${m.id}`}>
                      {m.name}
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      </div>
      <aside className="h-fit">
        <Panel title="History">
          <HistoryList entityType="location" entityId={id} />
        </Panel>
      </aside>
    </div>
  );
}
