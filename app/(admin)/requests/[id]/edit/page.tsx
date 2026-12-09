import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { requireUser } from "@/lib/auth";
import { db, schema } from "@/lib/db";
import { findLocationByAddress } from "@/lib/data";
import { formOptions } from "@/lib/options";
import { mergedRequestData } from "@/lib/requests";
import { MeetingForm, type MeetingDefaults } from "@/components/meeting-form";
import { approveWithEditsAction } from "../../actions";

// Admin pages read the session and live data on every request.
export const instant = false;

export const metadata: Metadata = { title: "Edit request" };

export default async function EditRequestPage({ params }: PageProps<"/requests/[id]/edit">) {
  await requireUser();
  const id = Number((await params).id);
  const request = db.select().from(schema.requests).where(eq(schema.requests.id, id)).get();
  if (!request) notFound();
  if (request.status !== "pending" || request.kind === "close") redirect(`/requests/${id}`);

  const data = mergedRequestData(request);
  const meeting = request.meetingId ? db.select().from(schema.meetings).where(eq(schema.meetings.id, request.meetingId)).get() : null;
  const knownLocation = data.address ? findLocationByAddress(data.address) : undefined;
  const online = data.attendance === "online";
  const defaults: MeetingDefaults = {
    ...data,
    slug: meeting?.slug,
    square: meeting?.square,
    regionId: meeting?.regionId,
    approximateAddress: online ? data.city : null,
    locationId: online ? null : knownLocation?.id ?? null,
    newLocation:
      !online && !knownLocation && data.address ? { name: data.locationName, formattedAddress: data.address, notes: data.locationNotes } : null,
    conferenceUrl: online || data.attendance === "hybrid" ? data.conferenceUrl : null,
  };

  return (
    <div className="space-y-4">
      <Link href={`/requests/${id}`} className="text-sm text-stone-500 hover:underline">
        ← Request #{id}
      </Link>
      <h1>Edit, then approve</h1>
      {defaults.newLocation && (
        <p className="rounded-md bg-amber-50 p-2 text-sm text-amber-900">
          The address isn&apos;t a saved location yet. Use “Find on map” to confirm it, or pick a saved location.
        </p>
      )}
      <MeetingForm action={approveWithEditsAction.bind(null, id)} {...formOptions()} defaults={defaults} submitLabel="Save and approve" isNew={!meeting} />
    </div>
  );
}
