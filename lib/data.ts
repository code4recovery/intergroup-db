import "server-only";
import { eq, sql } from "drizzle-orm";
import { db, schema } from "./db";
import { diff, logChange } from "./history";
import { schedulePublish } from "./feed";
import { nowSql, today } from "./format";
import { ADDRESS_NOT_FOUND, geocode, geocodingEnabled } from "./geocode";
import { MAX_PIN_DISTANCE, PIN_TOO_FAR, distanceMeters } from "./distance";
import { LANGUAGE_REQUIRED, MEETING_TYPES, hasLanguage, typesProblem } from "./meeting-types";
import {
  clean,
  cleanEmail,
  cleanPhone,
  cleanNotes,
  cleanUrl,
  readContributionFields,
  groupKey,
  parseTime,
  slugify,
  readEndTime,
  cleanServiceNumber,
  SERVICE_NUMBER_ERROR,
} from "./normalize";
import { findAreaGroup } from "./area";

export type Meeting = typeof schema.meetings.$inferSelect;
export type Location = typeof schema.locations.$inferSelect;
export type Group = typeof schema.groups.$inferSelect;
export type Contact = typeof schema.contacts.$inferSelect;

export class ValidationError extends Error {
  constructor(public fields: Record<string, string>) {
    super(Object.values(fields).join(" "));
  }
}

const str = (form: FormData, key: string) => clean(form.get(key));
const num = (form: FormData, key: string) => {
  const s = str(form, key);
  if (s == null) return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
};

// --- groups ------------------------------------------------------------------

export function findGroupByName(name: string) {
  const key = groupKey(name);
  return db.select().from(schema.groups).all().find((g) => groupKey(g.name) === key);
}

/** Returns the id of the group with this name, creating it if needed. */
export function ensureGroup(name: string | null, userId: number | null): number | null {
  if (!name) return null;
  const existing = findGroupByName(name);
  if (existing) return existing.id;
  const row = db.insert(schema.groups).values({ name }).returning().get();
  logChange({ userId, entityType: "group", entityId: row.id, action: "create", diff: diff(null, { name }) });
  return row.id;
}

export async function saveGroup(id: number | null, form: FormData, userId: number) {
  const values = {
    name: str(form, "name") ?? "",
    notes: cleanNotes(form.get("notes")),
    intergroupId: str(form, "intergroupId"),
    areaId: cleanServiceNumber(form.get("areaId")),
  };
  if (!values.name) throw new ValidationError({ name: "Name is required." });
  if (values.areaId === undefined) throw new ValidationError({ areaId: SERVICE_NUMBER_ERROR });
  const clash = findGroupByName(values.name);
  if (clash && clash.id !== id) throw new ValidationError({ name: `There is already a group called "${clash.name}".` });

  const before = id ? db.select().from(schema.groups).where(eq(schema.groups.id, id)).get() : null;
  let groupId = id;
  if (id) {
    db.update(schema.groups).set({ ...values, updatedAt: nowSql() }).where(eq(schema.groups.id, id)).run();
  } else {
    groupId = db.insert(schema.groups).values(values).returning().get().id;
  }
  // A new service number links (or unlinks) the Area record now, rather than at the next daily import.
  if (values.areaId !== (before?.areaId ?? null)) {
    const area = findAreaGroup(values.areaId);
    db.update(schema.groups)
      .set({ areaRecord: area?.record ?? null, areaSyncedAt: area?.syncedAt ?? null })
      .where(eq(schema.groups.id, groupId!))
      .run();
  }
  logChange({ userId, entityType: "group", entityId: groupId!, action: id ? "update" : "create", diff: diff(before ?? null, values) });
  schedulePublish();
  return groupId!;
}

// --- contacts (private) ----------------------------------------------------------

export function saveContact(id: number | null, groupId: number, form: FormData, userId: number) {
  const values = {
    groupId,
    name: str(form, "name") ?? "",
    role: str(form, "role"),
    email: cleanEmail(form.get("email")),
    phone: cleanPhone(form.get("phone")),
    termStart: str(form, "termStart"),
    termEnd: str(form, "termEnd"),
    notes: cleanNotes(form.get("notes")),
  };
  if (!values.name) throw new ValidationError({ name: "Name is required." });
  const before = id ? db.select().from(schema.contacts).where(eq(schema.contacts.id, id)).get() : null;
  let contactId = id;
  if (id) db.update(schema.contacts).set({ ...values, updatedAt: nowSql() }).where(eq(schema.contacts.id, id)).run();
  else contactId = db.insert(schema.contacts).values(values).returning().get().id;
  logChange({ userId, entityType: "contact", entityId: contactId!, action: id ? "update" : "create", diff: diff(before ?? null, values) });
  return contactId!;
}

export function deleteContact(id: number, userId: number) {
  const before = db.select().from(schema.contacts).where(eq(schema.contacts.id, id)).get();
  if (!before) return;
  db.delete(schema.contacts).where(eq(schema.contacts.id, id)).run();
  logChange({ userId, entityType: "contact", entityId: id, action: "delete", diff: diff(before, { name: null }) });
}

// --- visits (private) --------------------------------------------------------------

export function getVisit(id: number) {
  return db.select().from(schema.visits).where(eq(schema.visits.id, id)).get();
}

/** Logs a visit to a group, or changes one. A changed visit keeps its group and who logged it. */
export function saveVisit(id: number | null, groupId: number, form: FormData, userId: number) {
  const values = { visitedOn: str(form, "visitedOn") ?? "", notes: cleanNotes(form.get("notes")) };
  const date = new Date(`${values.visitedOn}T00:00:00Z`);
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== values.visitedOn) {
    throw new ValidationError({ visitedOn: "Enter the date of the visit." });
  }
  if (values.visitedOn > today()) throw new ValidationError({ visitedOn: "The visit can't be in the future." });

  if (id) {
    const before = getVisit(id);
    if (!before) return;
    db.update(schema.visits).set({ ...values, updatedAt: nowSql() }).where(eq(schema.visits.id, id)).run();
    logChange({ userId, entityType: "visit", entityId: id, action: "update", diff: diff(before, values) });
    return;
  }
  const row = db.insert(schema.visits).values({ ...values, groupId, userId }).returning().get();
  logChange({ userId, entityType: "visit", entityId: row.id, action: "create", diff: diff(null, { groupId, ...values }) });
}

export function deleteVisit(id: number, userId: number) {
  const before = getVisit(id);
  if (!before) return;
  db.delete(schema.visits).where(eq(schema.visits.id, id)).run();
  logChange({ userId, entityType: "visit", entityId: id, action: "delete", diff: diff(before, { groupId: null, visitedOn: null, notes: null }) });
}

// --- locations -------------------------------------------------------------------

export function findLocationByAddress(address: string) {
  return db
    .select()
    .from(schema.locations)
    .where(sql`lower(${schema.locations.formattedAddress}) = ${address.trim().toLowerCase()}`)
    .get();
}

type LocationInput = {
  name: string | null;
  formattedAddress: string;
  latitude: number | null;
  longitude: number | null;
  geocodedLatitude?: number | null;
  geocodedLongitude?: number | null;
  regionId: number | null;
  notes?: string | null;
};

function readLocation(form: FormData, prefix = ""): LocationInput {
  return {
    name: str(form, `${prefix}name`),
    formattedAddress: str(form, `${prefix}formattedAddress`) ?? "",
    latitude: num(form, `${prefix}latitude`),
    longitude: num(form, `${prefix}longitude`),
    geocodedLatitude: num(form, `${prefix}geocodedLatitude`),
    geocodedLongitude: num(form, `${prefix}geocodedLongitude`),
    regionId: num(form, `${prefix}regionId`),
    notes: cleanNotes(form.get(`${prefix}notes`)),
  };
}

/**
 * Settles where the address puts the location (the center of the pin's allowed area) and checks
 * the pin is within MAX_PIN_DISTANCE of it. While the address is unchanged the saved point is
 * kept, whatever the form sends; a new or changed address uses the point geocodeLocation found
 * (or, with lookups off, the pin itself). Returns an error message if the pin is too far.
 */
export function settlePin(values: LocationInput, before: Location | null | undefined): string | undefined {
  const sameAddress = before && before.formattedAddress.toLowerCase() === values.formattedAddress.toLowerCase();
  if (sameAddress) {
    values.geocodedLatitude = before.geocodedLatitude ?? before.latitude;
    values.geocodedLongitude = before.geocodedLongitude ?? before.longitude;
  }
  if (values.geocodedLatitude == null || values.geocodedLongitude == null) {
    values.geocodedLatitude = values.latitude;
    values.geocodedLongitude = values.longitude;
  }
  if (values.latitude == null || values.longitude == null || values.geocodedLatitude == null || values.geocodedLongitude == null) return;
  const center = { latitude: values.geocodedLatitude, longitude: values.geocodedLongitude };
  // A meter of slack for rounding: the map rounds dragged pins to six decimal places.
  if (distanceMeters(center, values as { latitude: number; longitude: number }) > MAX_PIN_DISTANCE + 1) return PIN_TOO_FAR;
}

/**
 * Geocodes a new or changed address on the server, so no location is saved without a point from
 * the geocoder, whatever the browser sent. Uses the geocoder's formatted address. If the browser's
 * lookup was for a different address (or there was none), the pin moves to the new point.
 * With lookups off (GEOCODER_URL=off) the coordinates are entered by hand.
 * Returns an error message for the address field.
 */
export async function geocodeLocation(values: LocationInput, before: Location | null | undefined): Promise<string | undefined> {
  if (!values.formattedAddress) return;
  if (before && before.formattedAddress.toLowerCase() === values.formattedAddress.toLowerCase()) return;
  if (!geocodingEnabled()) return; // the caller still requires latitude and longitude
  const geo = await geocode(values.formattedAddress);
  if (!geo) return ADDRESS_NOT_FOUND;
  const lookedUp =
    values.geocodedLatitude != null && values.geocodedLongitude != null
      ? { latitude: values.geocodedLatitude, longitude: values.geocodedLongitude }
      : null;
  if (!lookedUp || values.latitude == null || values.longitude == null || distanceMeters(lookedUp, geo) > 1) {
    values.latitude = geo.latitude;
    values.longitude = geo.longitude;
  }
  values.formattedAddress = geo.formattedAddress;
  values.geocodedLatitude = geo.latitude;
  values.geocodedLongitude = geo.longitude;
}

/** Saves a location. Locations are unique by formatted address: a new one at a known address reuses it. */
export function upsertLocation(id: number | null, values: LocationInput, userId: number | null) {
  if (!values.formattedAddress) throw new ValidationError({ formattedAddress: "Address is required." });
  const clash = findLocationByAddress(values.formattedAddress);
  if (clash && clash.id !== id) {
    if (id) throw new ValidationError({ formattedAddress: `Another saved location already uses this address ("${clash.name ?? clash.formattedAddress}").` });
    return clash.id; // reuse the saved location
  }
  const before = id ? db.select().from(schema.locations).where(eq(schema.locations.id, id)).get() : null;
  let locationId = id;
  if (id) db.update(schema.locations).set({ ...values, updatedAt: nowSql() }).where(eq(schema.locations.id, id)).run();
  else locationId = db.insert(schema.locations).values(values).returning().get().id;
  logChange({ userId, entityType: "location", entityId: locationId!, action: id ? "update" : "create", diff: diff(before ?? null, values) });
  return locationId!;
}

const REGION_REQUIRED = "Choose a region.";
const POINT_REQUIRED = "Latitude and longitude are required.";

export async function saveLocation(id: number | null, form: FormData, userId: number) {
  const values = readLocation(form);
  const before = id ? db.select().from(schema.locations).where(eq(schema.locations.id, id)).get() : null;
  const addressError = await geocodeLocation(values, before);
  const pinError = addressError ? undefined : settlePin(values, before);
  const missingPoint = !addressError && (values.latitude == null || values.longitude == null);
  // Name, region and point are checked by each caller: here, the meeting form and resolveAddress.
  if (!values.name || !values.regionId || !values.formattedAddress || addressError || pinError || missingPoint) {
    throw new ValidationError({
      ...(values.name ? {} : { name: "Location name is required." }),
      ...(values.regionId ? {} : { regionId: REGION_REQUIRED }),
      ...(values.formattedAddress ? {} : { formattedAddress: "Address is required." }),
      ...(addressError ? { formattedAddress: addressError } : {}),
      ...(pinError ? { latitude: pinError } : {}),
      ...(missingPoint ? { latitude: POINT_REQUIRED } : {}),
    });
  }
  const locationId = upsertLocation(id, values, userId);
  schedulePublish();
  return locationId;
}

/** The region named after a city, preferring a top-level region ("San Jose" over a part of it). */
function regionForCity(city: string | undefined) {
  if (!city) return null;
  const matches = db
    .select()
    .from(schema.regions)
    .where(sql`lower(${schema.regions.name}) = ${city.toLowerCase()}`)
    .all();
  return (matches.find((r) => r.parentId == null) ?? matches[0])?.id ?? null;
}

/**
 * Finds a saved location for a free-text address from the public form. A new location needs what
 * the location page requires: a point from the geocoder, a name and a region (taken from the
 * geocoder's city). Throws a ValidationError naming what's missing, to be fixed with Edit, then approve.
 */
export async function resolveAddress(address: string, name: string | null, userId: number | null) {
  const known = findLocationByAddress(address);
  if (known) return known.id;
  const geo = await geocode(address);
  if (geo) {
    const match = findLocationByAddress(geo.formattedAddress);
    if (match) return match.id;
  }
  const regionId = regionForCity(geo?.city);
  if (!geo || !name || !regionId) {
    throw new ValidationError({
      ...(geo ? {} : { address: ADDRESS_NOT_FOUND }),
      ...(name ? {} : { locationName: "Location name is required." }),
      ...(regionId ? {} : { regionId: REGION_REQUIRED }),
    });
  }
  return upsertLocation(
    null,
    {
      name,
      formattedAddress: geo.formattedAddress,
      latitude: geo.latitude,
      longitude: geo.longitude,
      geocodedLatitude: geo.latitude,
      geocodedLongitude: geo.longitude,
      regionId,
    },
    userId,
  );
}

// --- meetings ----------------------------------------------------------------------

export type MeetingInput = Omit<typeof schema.meetings.$inferInsert, "id" | "createdAt" | "updatedAt" | "archivedAt">;

/** Approving a request needs a group: the person who sent it is added as one of its contacts. */
export const REQUEST_GROUP_REQUIRED = "Pick a group, or type a new group's name. The person who sent the request is added as its contact.";

/** Every meeting needs a group: outreach members find meetings, and log visits, through their groups. */
export const GROUP_REQUIRED = "Pick a group, or type a new group's name.";

/**
 * Reads the meeting form. Location may be an existing id or a new location (fields prefixed "loc_").
 * `forRequest` when saving approves a request, whose sender becomes the group's contact.
 */
export function readMeetingForm(
  form: FormData,
  userId: number | null,
  meetingId: number | null = null,
  { forRequest = false }: { forRequest?: boolean } = {},
) {
  const errors: Record<string, string> = {};
  if (!str(form, "groupName")) errors.groupName = forRequest ? REQUEST_GROUP_REQUIRED : GROUP_REQUIRED;
  const name = str(form, "name");
  if (!name) errors.name = "Name is required.";
  const dayValue = str(form, "day");
  const day = dayValue == null || dayValue === "" ? null : Number(dayValue);
  const time = parseTime(form.get("time"));
  if (day != null && !time) errors.time = "Start time is required.";
  const { endTime, error: durationError } = readEndTime(form, time);
  if (durationError) errors.duration = durationError;
  const types = form.getAll("types").map(String).filter((t) => t in MEETING_TYPES);
  const currentTypes = meetingId ? db.select({ types: schema.meetings.types }).from(schema.meetings).where(eq(schema.meetings.id, meetingId)).get()?.types : [];
  const typesError = hasLanguage(types) ? typesProblem(types, currentTypes ?? []) : LANGUAGE_REQUIRED;
  if (typesError) errors.types = typesError;

  const attendance = str(form, "attendance") ?? "in_person";
  const conferenceUrl = cleanUrl(form.get("conferenceUrl"));
  const conferencePhone = str(form, "conferencePhone");
  if (attendance !== "in_person" && !conferenceUrl && !conferencePhone && !types.includes("TC")) {
    errors.conferenceUrl = "Online meetings need a link or a phone number.";
  }

  let locationId: number | null = null;
  let approximateAddress: string | null = null;
  let regionId: number | null = null;
  let newLocation: LocationInput | null = null;
  if (attendance === "online") {
    approximateAddress = str(form, "approximateAddress");
    regionId = num(form, "regionId");
    if (!regionId) errors.regionId = REGION_REQUIRED;
    if (!approximateAddress) errors.approximateAddress = "Enter the city the meeting is based in, e.g. San Jose, CA, USA.";
  } else if (str(form, "locationId") === "new") {
    newLocation = readLocation(form, "loc_");
    if (!newLocation.formattedAddress) errors.loc_formattedAddress = "Enter the address of the new location.";
    if (!newLocation.name) errors.loc_name = "Location name is required.";
    if (!newLocation.regionId) errors.loc_regionId = REGION_REQUIRED;
    // The address is geocoded and the pin checked in saveMeeting, which can wait for the geocoder.
  } else {
    locationId = num(form, "locationId");
    if (!locationId) errors.locationId = "Choose a location, or add a new one.";
  }

  const contributions = readContributionFields(form, errors);
  if (Object.keys(errors).length) throw new ValidationError(errors);

  const input: MeetingInput = {
    slug: slugify(name!),
    name: name!,
    day,
    time,
    endTime,
    types: [...new Set(types)].sort(),
    notes: cleanNotes(form.get("notes")),
    groupId: ensureGroup(str(form, "groupName"), userId),
    locationId,
    approximateAddress,
    regionId,
    conferenceUrl: attendance === "in_person" ? null : conferenceUrl,
    conferenceUrlNotes: attendance === "in_person" ? null : cleanNotes(form.get("conferenceUrlNotes")),
    conferencePhone: attendance === "in_person" ? null : conferencePhone,
    conferencePhoneNotes: attendance === "in_person" ? null : cleanNotes(form.get("conferencePhoneNotes")),
    website: contributions.website,
    email: cleanEmail(form.get("email")),
    venmo: contributions.venmo,
    paypal: contributions.paypal,
    square: contributions.square,
  };
  return { input, newLocation };
}

function uniqueSlug(slug: string, id: number | null) {
  let candidate = slug;
  for (let i = 2; ; i++) {
    const clash = db.select().from(schema.meetings).where(eq(schema.meetings.slug, candidate)).get();
    if (!clash || clash.id === id) return candidate;
    candidate = `${slug}-${i}`;
  }
}

export async function saveMeeting(
  id: number | null,
  data: { input: MeetingInput; newLocation?: LocationInput | null },
  userId: number | null,
  requestId?: number,
) {
  const input = { ...data.input };
  if (data.newLocation) {
    const addressError = await geocodeLocation(data.newLocation, null);
    const pinError = addressError ? undefined : settlePin(data.newLocation, null);
    if (addressError) throw new ValidationError({ loc_formattedAddress: addressError });
    if (pinError) throw new ValidationError({ loc_latitude: pinError });
    if (data.newLocation.latitude == null || data.newLocation.longitude == null) throw new ValidationError({ loc_latitude: POINT_REQUIRED });
  }
  if (data.newLocation) input.locationId = upsertLocation(null, data.newLocation, userId);
  const before = id ? db.select().from(schema.meetings).where(eq(schema.meetings.id, id)).get() : null;
  // Slugs are made from the name once and then kept, since changing one breaks links to the meeting.
  input.slug = before ? before.slug : uniqueSlug(input.slug, id);

  // Online meetings: geocode the approximate city when it changes, so apps can place them.
  if (input.approximateAddress && input.approximateAddress !== before?.approximateAddress) {
    const geo = await geocode(input.approximateAddress);
    input.latitude = geo?.latitude ?? null;
    input.longitude = geo?.longitude ?? null;
  } else if (input.approximateAddress) {
    input.latitude = before?.latitude ?? null;
    input.longitude = before?.longitude ?? null;
  } else {
    input.latitude = null;
    input.longitude = null;
  }

  let meetingId = id;
  if (id) db.update(schema.meetings).set({ ...input, updatedAt: nowSql() }).where(eq(schema.meetings.id, id)).run();
  else meetingId = db.insert(schema.meetings).values(input).returning().get().id;
  logChange({
    userId,
    entityType: "meeting",
    entityId: meetingId!,
    action: id ? "update" : "create",
    diff: diff(before ?? null, input),
    requestId: requestId ?? null,
  });
  schedulePublish();
  return meetingId!;
}

export async function setMeetingArchived(id: number, archived: boolean, userId: number | null, requestId?: number) {
  const archivedAt = archived ? nowSql() : null;
  db.update(schema.meetings).set({ archivedAt, updatedAt: nowSql() }).where(eq(schema.meetings.id, id)).run();
  logChange({ userId, entityType: "meeting", entityId: id, action: archived ? "archive" : "restore", requestId: requestId ?? null });
  schedulePublish();
}
