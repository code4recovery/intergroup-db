import "server-only";
import { appUrl } from "./email";

export type GeocodeResult = { formattedAddress: string; latitude: number; longitude: number; city?: string };

// Code for Recovery's geocoding service (github.com/code4recovery/geo): it calls the Google
// Geocoding API with its own key, caches results, and returns Google's response unchanged.
// Set GEOCODER_URL=off to turn lookups off (the tests do).
const DEFAULT_URL = "https://geo.code4recovery.org/api/geocode";
const serviceUrl = () => (process.env.GEOCODER_URL === "off" ? null : process.env.GEOCODER_URL || DEFAULT_URL);

// Prefer results in and around Santa Clara County.
const BOUNDS = { north: 37.49, south: 36.89, east: -121.2, west: -122.2 };

type GoogleResponse = {
  status?: string;
  results?: {
    formatted_address: string;
    geometry: { location: { lat: number; lng: number } };
    address_components: { long_name: string; types: string[] }[];
  }[];
};

/** Looks an address up. Returns null when lookups are off, the service fails, or nothing is found. */
export async function geocode(address: string): Promise<GeocodeResult | null> {
  const base = serviceUrl();
  if (!base || !address.trim()) return null;
  const url = new URL(base);
  url.searchParams.set("application", "intergroup-db");
  url.searchParams.set("referrer", appUrl());
  url.searchParams.set("search", address);
  url.searchParams.set("language", "en");
  for (const [key, value] of Object.entries(BOUNDS)) url.searchParams.set(key, String(value));

  let data: GoogleResponse;
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(10_000) });
    if (!res.ok) {
      console.error("Geocoding failed", res.status, await res.text());
      return null;
    }
    data = (await res.json()) as GoogleResponse;
  } catch (error) {
    console.error("Geocoding failed", error);
    return null;
  }
  const first = data.results?.[0];
  if (!first) return null;
  return {
    formattedAddress: first.formatted_address,
    latitude: first.geometry.location.lat,
    longitude: first.geometry.location.lng,
    city: first.address_components.find((c) => c.types.includes("locality"))?.long_name,
  };
}

export const ADDRESS_NOT_FOUND = "Couldn't find that address. Check it and try again.";

export const geocodingEnabled = () => serviceUrl() != null;
