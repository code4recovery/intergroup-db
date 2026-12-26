import "server-only";
import { eq } from "drizzle-orm";
import { db, schema } from "./db";
import type { RequestData } from "./db/schema";
import { REQUEST_GROUP_REQUIRED, ValidationError, ensureGroup, resolveAddress, saveMeeting, setMeetingArchived, type MeetingInput } from "./data";
import { diff, logChange } from "./history";
import { nowSql, dayName, formatTime } from "./format";
import { slugify } from "./normalize";
import { typeLabel, withDefaultLanguage } from "./meeting-types";

export type Request = typeof schema.requests.$inferSelect;

/** The current meeting expressed in the same shape as a request, for side-by-side review. */
export function meetingAsRequestData(meetingId: number): RequestData {
  const m = db.select().from(schema.meetings).where(eq(schema.meetings.id, meetingId)).get();
  if (!m) return {};
  const location = m.locationId ? db.select().from(schema.locations).where(eq(schema.locations.id, m.locationId)).get() : null;
  const group = m.groupId ? db.select().from(schema.groups).where(eq(schema.groups.id, m.groupId)).get() : null;
  return {
    name: m.name,
    day: m.day,
    time: m.time,
    endTime: m.endTime,
    types: m.types,
    notes: m.notes,
    groupName: group?.name ?? null,
    attendance: location ? (m.conferenceUrl || m.conferencePhone ? "hybrid" : "in_person") : "online",
    locationName: location?.name ?? null,
    address: location?.formattedAddress ?? null,
    city: m.approximateAddress,
    locationNotes: location?.notes ?? null,
    conferenceUrl: m.conferenceUrl,
    conferenceUrlNotes: m.conferenceUrlNotes,
    conferencePhone: m.conferencePhone,
    conferencePhoneNotes: m.conferencePhoneNotes,
    website: m.website,
    email: m.email,
    venmo: m.venmo,
    paypal: m.paypal,
  };
}

export const REQUEST_FIELDS: { key: keyof RequestData; label: string; format?: (v: unknown) => string }[] = [
  { key: "name", label: "Name" },
  { key: "day", label: "Day", format: (v) => (v === undefined ? "" : dayName(v as number | null)) },
  { key: "time", label: "Start", format: (v) => formatTime(v as string) },
  { key: "endTime", label: "End", format: (v) => formatTime(v as string) },
  { key: "types", label: "Types", format: (v) => ((v as string[]) ?? []).map(typeLabel).join(", ") },
  { key: "groupName", label: "Group" },
  { key: "attendance", label: "Attendance", format: (v) => ({ in_person: "In person", hybrid: "In person and online", online: "Online" })[v as string] ?? "" },
  { key: "locationName", label: "Location" },
  { key: "address", label: "Address" },
  { key: "city", label: "City (online)" },
  { key: "locationNotes", label: "Location notes" },
  { key: "notes", label: "Notes" },
  { key: "conferenceUrl", label: "Meeting link" },
  { key: "conferenceUrlNotes", label: "Link notes" },
  { key: "conferencePhone", label: "Dial-in" },
  { key: "conferencePhoneNotes", label: "Dial-in notes" },
  { key: "website", label: "Website" },
  { key: "email", label: "Email" },
  { key: "venmo", label: "Venmo" },
  { key: "paypal", label: "PayPal" },
];

export function sameValue(a: unknown, b: unknown) {
  const norm = (v: unknown) => (Array.isArray(v) ? [...v].sort() : v === "" || v === undefined ? null : v);
  return JSON.stringify(norm(a)) === JSON.stringify(norm(b));
}

/** Merges a request into the current meeting (if any) and returns meeting form defaults. */
export function mergedRequestData(request: Request): RequestData {
  const current = request.meetingId ? meetingAsRequestData(request.meetingId) : {};
  return { ...current, ...request.data };
}

/** Turns request data into a meeting record, resolving the group and location. */
async function toMeetingInput(data: RequestData, current: typeof schema.meetings.$inferSelect | null, userId: number) {
  const online = data.attendance === "online";
  let locationId: number | null = null;
  if (!online && data.address) {
    const currentLocation = current?.locationId
      ? db.select().from(schema.locations).where(eq(schema.locations.id, current.locationId)).get()
      : null;
    locationId =
      currentLocation && currentLocation.formattedAddress.toLowerCase() === data.address.toLowerCase()
        ? currentLocation.id
        : await resolveAddress(data.address, data.locationName ?? null, userId);
  }
  const input: MeetingInput = {
    slug: current?.slug ?? slugify(data.name ?? "meeting"),
    name: data.name ?? current?.name ?? "Untitled meeting",
    day: data.day ?? null,
    time: data.time ?? null,
    endTime: data.endTime ?? null,
    types: withDefaultLanguage(data.types ?? []),
    notes: data.notes ?? null,
    groupId: ensureGroup(data.groupName ?? null, userId),
    locationId,
    approximateAddress: online ? data.city ?? null : null,
    regionId: online ? current?.regionId ?? null : null,
    conferenceUrl: data.attendance === "in_person" ? null : data.conferenceUrl ?? null,
    conferenceUrlNotes: data.attendance === "in_person" ? null : data.conferenceUrlNotes ?? null,
    conferencePhone: data.attendance === "in_person" ? null : data.conferencePhone ?? null,
    conferencePhoneNotes: data.attendance === "in_person" ? null : data.conferencePhoneNotes ?? null,
    website: data.website ?? null,
    email: data.email ?? null,
    venmo: data.venmo ?? null,
    paypal: data.paypal ?? null,
    square: current?.square ?? null,
  };
  return input;
}

function markReviewed(request: Request, status: "approved" | "declined", userId: number, note?: string | null) {
  db.update(schema.requests)
    .set({ status, reviewedBy: userId, reviewedAt: nowSql(), reviewNote: note ?? null })
    .where(eq(schema.requests.id, request.id))
    .run();
  logChange({ userId, entityType: "request", entityId: request.id, action: status === "approved" ? "approve" : "decline" });
}

/**
 * Adds the person who sent an approved request as a contact of the meeting's group, so the office can
 * reach them later. Approving requires a group (see `needsGroup`). Skipped for close requests, and
 * when the group already has a contact with that email.
 */
export function addSubmitterAsContact(request: Request, meetingId: number, userId: number) {
  const email = request.submitterEmail;
  if (request.kind === "close" || !email) return;
  const meeting = db.select().from(schema.meetings).where(eq(schema.meetings.id, meetingId)).get();

  const groupId = meeting?.groupId;
  if (!groupId) return;

  const known = db
    .select({ email: schema.contacts.email })
    .from(schema.contacts)
    .where(eq(schema.contacts.groupId, groupId))
    .all()
    .some((c) => c.email?.toLowerCase() === email.toLowerCase());
  if (known) return;

  const values = { groupId, name: request.submitterName ?? email, email, notes: `Sent request #${request.id}.` };
  const contact = db.insert(schema.contacts).values(values).returning().get();
  logChange({ userId, entityType: "contact", entityId: contact.id, action: "create", diff: diff(null, values), requestId: request.id });
}

/** Whether approving needs a group first: the request names none and the meeting has none. */
export function needsGroup(request: Request) {
  return request.kind !== "close" && !mergedRequestData(request).groupName?.trim();
}

/** Applies a request as submitted. Returns the meeting id. */
export async function approveRequest(request: Request, userId: number) {
  if (needsGroup(request)) throw new ValidationError({ groupName: REQUEST_GROUP_REQUIRED });
  let meetingId = request.meetingId;
  if (request.kind === "close") {
    if (meetingId) await setMeetingArchived(meetingId, true, userId, request.id);
  } else {
    const current = meetingId ? db.select().from(schema.meetings).where(eq(schema.meetings.id, meetingId)).get() ?? null : null;
    const data = mergedRequestData(request);
    meetingId = await saveMeeting(current?.id ?? null, { input: await toMeetingInput(data, current, userId) }, userId, request.id);
  }
  markReviewed(request, "approved", userId);
  if (meetingId) addSubmitterAsContact(request, meetingId, userId);
  if (!request.meetingId && meetingId) {
    db.update(schema.requests).set({ meetingId }).where(eq(schema.requests.id, request.id)).run();
  }
  return meetingId;
}

export function declineRequest(request: Request, userId: number, note: string | null) {
  markReviewed(request, "declined", userId, note);
}

export function markApprovedAfterEdit(request: Request, meetingId: number, userId: number) {
  markReviewed(request, "approved", userId, "Approved with edits");
  addSubmitterAsContact(request, meetingId, userId);
  if (!request.meetingId) db.update(schema.requests).set({ meetingId }).where(eq(schema.requests.id, request.id)).run();
}
