import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { eq } from "drizzle-orm";
import { requireUser } from "@/lib/auth";
import { db, schema } from "@/lib/db";
import { demoMeetingUrl, formatDateTime } from "@/lib/format";
import { formOptions } from "@/lib/options";
import { MeetingForm } from "@/components/meeting-form";
import { Panel } from "@/components/panel";
import { HistoryList } from "@/components/history-list";
import { ArchiveButton } from "@/components/archive-button";
import { archiveMeetingAction, saveMeetingAction } from "../actions";

// Admin pages read the session and live data on every request.
export const instant = false;

export const metadata: Metadata = { title: "Edit meeting" };

export default async function MeetingPage({ params, searchParams }: PageProps<"/meetings/[id]">) {
  await requireUser();
  const id = Number((await params).id);
  const { saved } = await searchParams;
  const meeting = db.select().from(schema.meetings).where(eq(schema.meetings.id, id)).get();
  if (!meeting) notFound();
  const group = meeting.groupId ? db.select().from(schema.groups).where(eq(schema.groups.id, meeting.groupId)).get() : null;
  const location = meeting.locationId ? db.select().from(schema.locations).where(eq(schema.locations.id, meeting.locationId)).get() : null;

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_20rem]">
      <div className="space-y-4">
        <div>
          <Link href="/meetings" className="text-sm text-stone-500 hover:underline">
            ← Meetings
          </Link>
          <h1 className="mt-1">{meeting.name}</h1>
          {meeting.archivedAt && (
            <p className="mt-2 rounded-md bg-amber-50 p-2 text-sm text-amber-900">
              Archived {formatDateTime(meeting.archivedAt)}. It is hidden from the public list.
            </p>
          )}
          {saved && <p className="mt-2 rounded-md bg-green-50 p-2 text-sm text-green-900">Saved. The public list has been updated.</p>}
        </div>
        <MeetingForm
          key={meeting.updatedAt}
          action={saveMeetingAction.bind(null, id)}
          {...formOptions()}
          defaults={{ ...meeting, groupName: group?.name }}
        />
      </div>
      <aside className="space-y-4">
        {/* Archived meetings aren't on the public site. */}
        {!meeting.archivedAt && (
          <a className="btn w-full py-2.5" href={demoMeetingUrl(meeting.slug)} target="_blank" rel="noopener noreferrer">
            View in demo
            {/* A box with an arrow leaving it, pointing up and to the right. */}
            <svg aria-hidden="true" viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
              <path d="M14 4h6v6" />
              <path d="M20 4l-9 9" />
              <path d="M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5" />
            </svg>
            <span className="sr-only">(opens in a new window)</span>
          </a>
        )}
        <Panel title="Meta" className="text-sm" footer={`Last updated ${formatDateTime(meeting.updatedAt)}`}>
          <div className="space-y-2">
            {group && (
              <p>
                Group:{" "}
                <Link className="link" href={`/groups/${group.id}`}>
                  {group.name}
                </Link>
              </p>
            )}
            {location && (
              <p>
                Location:{" "}
                <Link className="link" href={`/locations/${location.id}`}>
                  {location.name ?? location.formattedAddress}
                </Link>
              </p>
            )}
            <form action={archiveMeetingAction.bind(null, id, !meeting.archivedAt)}>
              {meeting.archivedAt ? <button className="btn">Restore meeting</button> : <ArchiveButton />}
            </form>
          </div>
        </Panel>
        <Panel title="History">
          <HistoryList entityType="meeting" entityId={id} />
        </Panel>
      </aside>
    </div>
  );
}
