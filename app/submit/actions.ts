"use server";

import { headers } from "next/headers";
import { and, eq, isNull } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import type { RequestData } from "@/lib/db/schema";
import { emailLinkUrl, sendEmail } from "@/lib/email";
import { LANGUAGE_REQUIRED, MEETING_TYPES, hasLanguage, typesProblem } from "@/lib/meeting-types";
import { clean, cleanEmail, cleanNotes, cleanUrl, parseTime, readContributionFields, readEndTime } from "@/lib/normalize";
import { meetingAsRequestData, REQUEST_FIELDS, sameValue } from "@/lib/requests";
import { verifyTurnstile } from "@/lib/turnstile";
import { ADDRESS_NOT_FOUND, geocode, geocodingEnabled } from "@/lib/geocode";

export type SubmitState = { error?: string; fields?: Record<string, string>; done?: boolean } | undefined;

/** Public meeting details for prefilling a change request. */
export async function lookupMeeting(slug: string) {
  const meeting = db
    .select()
    .from(schema.meetings)
    .where(and(eq(schema.meetings.slug, slug), isNull(schema.meetings.archivedAt)))
    .get();
  return meeting ? meetingAsRequestData(meeting.id) : null;
}

/** Checks an address from the public form against the geocoder, returning its formatted version. */
export async function lookupAddress(address: string): Promise<{ formattedAddress?: string; error?: string }> {
  const search = address.trim().slice(0, 300);
  if (!search || !geocodingEnabled()) return {};
  const geo = await geocode(search);
  return geo ? { formattedAddress: geo.formattedAddress } : { error: ADDRESS_NOT_FOUND };
}

export async function submitRequest(_prev: SubmitState, form: FormData): Promise<SubmitState> {
  // Honeypot: real people never see this field.
  if (clean(form.get("company"))) return { done: true };
  const ip = (await headers()).get("fly-client-ip") ?? (await headers()).get("x-forwarded-for");
  if (!(await verifyTurnstile(clean(form.get("cf-turnstile-response")), ip))) {
    return { error: "Please complete the spam check and try again." };
  }

  const kind = clean(form.get("kind")) as "new" | "change" | "close";
  if (!["new", "change", "close"].includes(kind)) return { error: "Choose what you'd like to do." };
  const errors: Record<string, string> = {};

  let meetingId: number | null = null;
  if (kind !== "new") {
    const slug = clean(form.get("meeting"));
    const meeting = slug ? db.select().from(schema.meetings).where(eq(schema.meetings.slug, slug)).get() : null;
    if (!meeting) errors.meeting = "Choose the meeting.";
    meetingId = meeting?.id ?? null;
  }

  const submitterName = clean(form.get("submitterName"));
  const submitterEmail = cleanEmail(form.get("submitterEmail"));
  if (!submitterEmail || !/^\S+@\S+\.\S+$/.test(submitterEmail)) errors.submitterEmail = "Enter your email so the office can follow up.";

  let data: RequestData = {};
  if (kind !== "close") {
    const attendance = (clean(form.get("attendance")) ?? "in_person") as RequestData["attendance"];
    const dayValue = clean(form.get("day"));
    const time = parseTime(form.get("time"));
    const { endTime, error: durationError } = readEndTime(form, time);
    if (durationError) errors.duration = durationError;
    const contributions = readContributionFields(form, errors);
    data = {
      name: clean(form.get("name")) ?? undefined,
      day: dayValue == null ? null : Number(dayValue),
      time,
      endTime,
      types: form.getAll("types").map(String).filter((t) => t in MEETING_TYPES).sort(),
      notes: cleanNotes(form.get("notes")),
      groupName: clean(form.get("groupName")),
      attendance,
      locationName: attendance === "online" ? null : clean(form.get("locationName")),
      address: attendance === "online" ? null : clean(form.get("address")),
      city: attendance === "online" ? clean(form.get("city")) : null,
      conferenceUrl: attendance === "in_person" ? null : cleanUrl(form.get("conferenceUrl")),
      conferenceUrlNotes: attendance === "in_person" ? null : cleanNotes(form.get("conferenceUrlNotes")),
      conferencePhone: attendance === "in_person" ? null : clean(form.get("conferencePhone")),
      conferencePhoneNotes: attendance === "in_person" ? null : cleanNotes(form.get("conferencePhoneNotes")),
      website: contributions.website,
      email: cleanEmail(form.get("email")),
      venmo: contributions.venmo,
      paypal: contributions.paypal,
    };
    if (!data.name) errors.name = "Meeting name is required.";
    const currentTypes = kind === "change" && meetingId ? meetingAsRequestData(meetingId).types ?? [] : [];
    const typesError = hasLanguage(data.types ?? []) ? typesProblem(data.types ?? [], currentTypes) : LANGUAGE_REQUIRED;
    if (typesError) errors.types = typesError;
    if (data.day != null && !data.time) errors.time = "Start time is required.";
    if (attendance !== "online" && !data.locationName) errors.locationName = "Location name is required for in-person meetings.";
    if (attendance !== "online" && !data.address) errors.address = "Address is required for in-person meetings.";
    // Only addresses the geocoder can place, written the way it writes them, so approving makes a mappable location.
    const unchangedAddress = kind === "change" && meetingId && sameValue(data.address, meetingAsRequestData(meetingId).address);
    if (data.address && !unchangedAddress && geocodingEnabled()) {
      const geo = await geocode(data.address);
      if (geo) data.address = geo.formattedAddress;
      else errors.address = ADDRESS_NOT_FOUND;
    }
    if (attendance === "online" && !data.city) errors.city = "Which city is the meeting based in?";
    if (attendance !== "in_person" && !data.conferenceUrl && !data.conferencePhone) errors.conferenceUrl = "Add the meeting link or dial-in number.";

    // For a change, keep only what actually changed.
    if (kind === "change" && meetingId) {
      const current = meetingAsRequestData(meetingId);
      data = Object.fromEntries(
        Object.entries(data).filter(([k, v]) => !sameValue(v, current[k as keyof RequestData])),
      ) as RequestData;
      if (!Object.keys(data).length && !clean(form.get("message"))) errors.form = "Nothing was changed. Edit the details, or describe the change in the message box.";
    }
  }

  if (Object.keys(errors).length) return { error: errors.form ?? "Please fix the highlighted fields.", fields: errors };

  const request = db
    .insert(schema.requests)
    .values({
      kind,
      meetingId,
      data,
      message: cleanNotes(form.get("message")),
      submitterName,
      submitterEmail,
    })
    .returning()
    .get();

  const what = { new: "New meeting", change: "Meeting change", close: "Meeting closed" }[kind];
  const summary = REQUEST_FIELDS.filter((f) => data[f.key] !== undefined)
    .map((f) => `${f.label}: ${f.format ? f.format(data[f.key]) : data[f.key] ?? ""}`)
    .join("\n");
  const office = process.env.OFFICE_EMAIL;
  if (office) {
    await sendEmail({
      to: office,
      replyTo: submitterEmail!,
      subject: `${what} request: ${data.name ?? (meetingId ? meetingAsRequestData(meetingId).name : "")}`,
      text: `${submitterName ?? "Someone"} (${submitterEmail}) sent a request.\n\n${summary}\n\n${request.message ?? ""}\n\nReview it: ${await emailLinkUrl(`/requests/${request.id}`)}`,
    });
  }
  if (form.get("sendCopy")) {
    await sendEmail({
      to: submitterEmail!,
      subject: `We received your request (${what.toLowerCase()})`,
      text: `Thank you${submitterName ? `, ${submitterName}` : ""}. The Central Office will review your request and update the meeting list.\n\n${summary}\n\n${request.message ?? ""}`,
    });
  }
  return { done: true };
}
