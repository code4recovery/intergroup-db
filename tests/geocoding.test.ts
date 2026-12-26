import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { eq } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { ValidationError, readMeetingForm, saveLocation, saveMeeting } from "@/lib/data";
import { DEFAULT_LANGUAGE } from "@/lib/meeting-types";
import { approveRequest } from "@/lib/requests";

const FOUND = { lat: 37.3, lng: -121.9, city: "Geo City" };
// The stub's formatted version of an address: the address itself, ending in the city.
const formatted = (search: string) => `${search.toUpperCase()}, Geo City, CA, USA`;

// Stands in for the geocoding service: any address with "nowhere" in it isn't found.
function stubGeocoder() {
  process.env.GEOCODER_URL = "https://geocoder.test/api";
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: URL) => {
      const search = url.searchParams.get("search") ?? "";
      const results = search.includes("nowhere")
        ? []
        : [{ formatted_address: formatted(search), geometry: { location: { lat: FOUND.lat, lng: FOUND.lng } }, address_components: [{ long_name: FOUND.city, types: ["locality"] }] }];
      return new Response(JSON.stringify({ status: results.length ? "OK" : "ZERO_RESULTS", results }));
    }),
  );
}

const userId = () => db.insert(schema.users).values({ email: `geo-${Math.random()}@example.org` }).returning().get().id;
const regionId = () => db.insert(schema.regions).values({ name: `Geo Region ${Math.random()}` }).returning().get().id;

function locationForm(values: Record<string, string>) {
  const form = new FormData();
  for (const [key, value] of Object.entries(values)) form.set(key, value);
  return form;
}

describe("saving a location with lookups on", () => {
  beforeEach(stubGeocoder);
  afterEach(() => {
    process.env.GEOCODER_URL = "off";
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("refuses an address the geocoder can't find", async () => {
    const error = await saveLocation(null, locationForm({ name: "Hall", formattedAddress: "1 nowhere road", regionId: String(regionId()) }), userId()).catch((e) => e);
    expect(error).toBeInstanceOf(ValidationError);
    expect(error.fields.formattedAddress).toMatch(/Couldn't find that address/);
  });

  it("saves the geocoder's address and point, even when the browser sent none", async () => {
    const id = await saveLocation(null, locationForm({ name: "Geo Hall", formattedAddress: "100 geo test st", regionId: String(regionId()) }), userId());
    const saved = db.select().from(schema.locations).where(eq(schema.locations.id, id)).get()!;
    expect(saved.formattedAddress).toBe(formatted("100 geo test st"));
    expect([saved.latitude, saved.longitude, saved.geocodedLatitude, saved.geocodedLongitude]).toEqual([FOUND.lat, FOUND.lng, FOUND.lat, FOUND.lng]);
  });

  it("geocodes a new location from the meeting form", async () => {
    const form = locationForm({
      name: "Geo Meeting",
      groupName: "Geocoded Group",
      day: "1",
      time: "19:00",
      types: DEFAULT_LANGUAGE,
      locationId: "new",
      loc_name: "Nowhere Hall",
      loc_formattedAddress: "2 nowhere road",
      loc_regionId: String(regionId()),
      loc_latitude: "37.3",
      loc_longitude: "-121.9",
    });
    const user = userId();
    const error = await saveMeeting(null, readMeetingForm(form, user), user).catch((e) => e);
    expect(error).toBeInstanceOf(ValidationError);
    expect(error.fields.loc_formattedAddress).toMatch(/Couldn't find that address/);
  });
});

describe("approving a request as submitted", () => {
  beforeEach(stubGeocoder);
  afterEach(() => {
    process.env.GEOCODER_URL = "off";
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  const request = (data: Record<string, unknown>) =>
    db
      .insert(schema.requests)
      .values({ kind: "new", data: { day: 2, time: "19:00", types: ["O"], attendance: "in_person", groupName: "Geo Test Group", ...data }, submitterEmail: "someone@example.org" })
      .returning()
      .get();

  it("names what a new location is missing", async () => {
    const error = await approveRequest(request({ name: "Unplaced Meeting", address: "9 nowhere lane" }), userId()).catch((e) => e);
    expect(error).toBeInstanceOf(ValidationError);
    expect(Object.keys(error.fields).sort()).toEqual(["address", "locationName", "regionId"]);
  });

  it("takes the region from the geocoder's city", async () => {
    const region = db.insert(schema.regions).values({ name: FOUND.city }).returning().get().id;
    const meetingId = await approveRequest(request({ name: "Placed Meeting", address: "100 Geo Test Street", locationName: "Geo Church" }), userId());
    const meeting = db.select().from(schema.meetings).where(eq(schema.meetings.id, meetingId!)).get()!;
    const location = db.select().from(schema.locations).where(eq(schema.locations.id, meeting.locationId!)).get()!;
    expect(location).toMatchObject({ name: "Geo Church", regionId: region, formattedAddress: formatted("100 Geo Test Street"), latitude: FOUND.lat });
  });
});

describe("a new location needs", () => {
  it("a name and a point in the meeting form", () => {
    const form = locationForm({ name: "Needs Meeting", day: "1", time: "19:00", types: DEFAULT_LANGUAGE, locationId: "new", loc_formattedAddress: "3 Needs St", loc_regionId: String(regionId()) });
    const error = (() => {
      try {
        readMeetingForm(form, userId());
      } catch (e) {
        return e as ValidationError;
      }
    })();
    expect(error?.fields.loc_name).toBe("Location name is required.");
  });

  it("latitude and longitude on the location page", async () => {
    const error = await saveLocation(null, locationForm({ name: "Pointless Hall", formattedAddress: "4 Needs St", regionId: String(regionId()) }), userId()).catch((e) => e);
    expect(error.fields).toEqual({ latitude: "Latitude and longitude are required." });
  });

  it("latitude and longitude in the meeting form", async () => {
    const user = userId();
    const form = locationForm({ name: "Pointless Meeting", groupName: "Geocoded Group", day: "1", time: "19:00", types: DEFAULT_LANGUAGE, locationId: "new", loc_name: "Pointless", loc_formattedAddress: "5 Needs St", loc_regionId: String(regionId()) });
    const error = await saveMeeting(null, readMeetingForm(form, user), user).catch((e) => e);
    expect(error.fields).toEqual({ loc_latitude: "Latitude and longitude are required." });
  });
});
