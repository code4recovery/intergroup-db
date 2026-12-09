import { after } from "next/server";
import { isNull } from "drizzle-orm";
import { db, schema } from "./db";
import { feedbackUrl, TIME_ZONE, utcToLocal } from "./format";
import { cleanServiceNumber } from "./normalize";
import { listRegions } from "./regions";
import { putFeed } from "./storage";


/** Builds the public Meeting Guide JSON feed. Never includes private contacts. */
export function buildFeed() {
  const regions = new Map(listRegions().map((r) => [r.id, r.path]));
  const locations = new Map(db.select().from(schema.locations).all().map((l) => [l.id, l]));
  const groups = new Map(db.select().from(schema.groups).all().map((g) => [g.id, g]));
  const meetings = db.select().from(schema.meetings).where(isNull(schema.meetings.archivedAt)).all();

  return meetings
    .map((m) => {
      const location = m.locationId ? locations.get(m.locationId) : undefined;
      const group = m.groupId ? groups.get(m.groupId) : undefined;
      const regionPath = regions.get((location ? location.regionId : m.regionId) ?? -1) ?? [];
      const entry: Record<string, unknown> = {
        name: m.name,
        slug: m.slug,
        day: m.day,
        time: m.time,
        end_time: m.endTime,
        timezone: TIME_ZONE,
        types: m.types,
        notes: m.notes,
        conference_url: m.conferenceUrl,
        conference_url_notes: m.conferenceUrlNotes,
        conference_phone: m.conferencePhone,
        conference_phone_notes: m.conferencePhoneNotes,
        location: location?.name ?? (location ? undefined : "Online Meeting"),
        location_notes: location?.notes,
        formatted_address: location?.formattedAddress ?? m.approximateAddress,
        latitude: location?.latitude ?? m.latitude,
        longitude: location?.longitude ?? m.longitude,
        regions: regionPath.length ? regionPath : undefined,
        group: group?.name,
        // The GSO / Area service number, as a nine-digit string ("000043294"). Anything saved before
        // numbers were checked that isn't one is left out.
        group_id: cleanServiceNumber(group?.areaId) ?? undefined,
        group_notes: group?.notes,
        website: m.website,
        email: m.email,
        venmo: m.venmo,
        paypal: m.paypal,
        square: m.square,
        // Where TSML UI's "Request a change" goes: the public form, filled in with this meeting.
        feedback_url: feedbackUrl(m.slug),
        // The latest change to the meeting, its location or its group, all of which the listing shows.
        // Stored in UTC; feeds give local time ("YYYY-MM-DD HH:MM:SS" in the meeting's time zone).
        updated: utcToLocal(latest(m.updatedAt, location?.updatedAt, group?.updatedAt)),
      };
      for (const key of Object.keys(entry)) if (entry[key] == null || entry[key] === "") delete entry[key];
      return entry;
    })
    .sort((a, b) => String(a.slug).localeCompare(String(b.slug)));
}

/**
 * Publishes the feed after the current response is sent, so saves don't wait on the upload.
 * Uploads run one at a time, and changes made while one runs are folded into a single follow-up
 * upload, so an older feed can never land after a newer one.
 */
export function schedulePublish() {
  try {
    after(runQueuedPublish);
  } catch {
    // Outside a request (scripts): publish right away.
    void runQueuedPublish();
  }
}

let running: Promise<void> | null = null;
let again = false;

async function runQueuedPublish() {
  if (running) {
    again = true;
    return running;
  }
  running = (async () => {
    do {
      again = false;
      await publishFeed();
    } while (again);
  })().finally(() => {
    running = null;
  });
  return running;
}

/** Rebuilds the feed and publishes it now; failures are logged, not thrown. */
export async function publishFeed() {
  try {
    const feed = buildFeed();
    const result = await putFeed(JSON.stringify(feed));
    return { count: feed.length, ...result };
  } catch (error) {
    console.error("Feed publish failed", error);
    return { count: 0, uploaded: false, error: String(error) };
  }
}

/** The latest of some stored times ("YYYY-MM-DD HH:MM:SS" sorts as text). */
function latest(...times: (string | null | undefined)[]) {
  return times.filter((t): t is string => !!t).reduce((a, b) => (b > a ? b : a));
}
