import { describe, expect, it } from "vitest";
import { MAX_PIN_DISTANCE, clampToRadius, distanceMeters } from "@/lib/distance";
import { settlePin, type Location } from "@/lib/data";

const address = { latitude: 37.3252021, longitude: -121.8472359 }; // 1122 Fair Ave, San Jose
// About 0.0009° of latitude per 100 m.
const north = (meters: number) => ({ latitude: address.latitude + meters / 111_195, longitude: address.longitude });

describe("distance", () => {
  it("measures meters between points", () => {
    expect(distanceMeters(address, address)).toBe(0);
    expect(distanceMeters(address, north(100))).toBeCloseTo(100, 0);
  });

  it("pulls a far point back to the edge of the circle", () => {
    const kept = clampToRadius(address, north(250));
    expect(distanceMeters(address, kept)).toBeCloseTo(MAX_PIN_DISTANCE, 0);
    expect(clampToRadius(address, north(40))).toEqual(north(40));
  });
});

describe("settlePin", () => {
  const values = (pin: { latitude: number; longitude: number }, geocoded?: { latitude: number; longitude: number }) => ({
    name: null,
    formattedAddress: "1122 Fair Ave, San Jose, CA 95122, USA",
    regionId: 1,
    latitude: pin.latitude,
    longitude: pin.longitude,
    geocodedLatitude: geocoded?.latitude ?? null,
    geocodedLongitude: geocoded?.longitude ?? null,
  });
  const saved = { formattedAddress: "1122 Fair Ave, San Jose, CA 95122, USA", latitude: address.latitude, longitude: address.longitude, geocodedLatitude: address.latitude, geocodedLongitude: address.longitude } as Location;

  it("allows a pin within 100 m of the address", () => {
    expect(settlePin(values(north(90), address), null)).toBeUndefined();
  });

  it("rejects a pin further than 100 m", () => {
    expect(settlePin(values(north(150), address), null)).toMatch(/at most 100 m/);
  });

  it("keeps the saved point while the address is unchanged, whatever the form sends", () => {
    const v = values(north(150), north(150));
    expect(settlePin(v, saved)).toMatch(/at most 100 m/);
    expect(v.geocodedLatitude).toBe(address.latitude);
  });

  it("uses the new lookup when the address changes", () => {
    const v = { ...values(north(1000), north(1000)), formattedAddress: "Somewhere else" };
    expect(settlePin(v, saved)).toBeUndefined();
    expect(v.geocodedLatitude).toBe(north(1000).latitude);
  });

  it("treats a pin with no lookup as its own address point", () => {
    const v = values(north(500));
    expect(settlePin(v, null)).toBeUndefined();
    expect(v.geocodedLatitude).toBe(v.latitude);
  });
});

describe("saving a location", () => {
  it("requires a name", async () => {
    const { db, schema } = await import("@/lib/db");
    const { saveLocation, ValidationError } = await import("@/lib/data");
    const regionId = db.insert(schema.regions).values({ name: "Name Test Region" }).returning().get().id;
    const userId = db.insert(schema.users).values({ email: "location-name@example.org", role: "admin" }).returning().get().id;
    const form = (name: string) => {
      const data = new FormData();
      for (const [key, value] of Object.entries({ name, formattedAddress: "1 Name Test St, San Jose, CA 95112, USA", regionId: String(regionId), latitude: "37.3", longitude: "-121.9" })) data.set(key, value);
      return data;
    };
    const error = await saveLocation(null, form("  "), userId).catch((e) => e);
    expect(error).toBeInstanceOf(ValidationError);
    expect(error.fields).toEqual({ name: "Location name is required." });
    await expect(saveLocation(null, form("Name Test Hall"), userId)).resolves.toBeTypeOf("number");
  });
});
