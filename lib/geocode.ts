import "server-only";

export type GeocodeResult = { formattedAddress: string; latitude: number; longitude: number; city?: string };

/** Looks an address up with the Google Geocoding API. Returns null when no key is set or nothing is found. */
export async function geocode(address: string): Promise<GeocodeResult | null> {
  const key = process.env.GOOGLE_MAPS_API_KEY;
  if (!key || !address.trim()) return null;
  const url = new URL("https://maps.googleapis.com/maps/api/geocode/json");
  url.searchParams.set("address", address);
  url.searchParams.set("key", key);
  // Bias results toward Santa Clara County.
  url.searchParams.set("bounds", "36.89,-122.2|37.49,-121.2");
  url.searchParams.set("region", "us");
  const res = await fetch(url);
  const data = (await res.json()) as {
    results?: {
      formatted_address: string;
      geometry: { location: { lat: number; lng: number } };
      address_components: { long_name: string; types: string[] }[];
    }[];
  };
  const first = data.results?.[0];
  if (!first) return null;
  return {
    formattedAddress: first.formatted_address,
    latitude: first.geometry.location.lat,
    longitude: first.geometry.location.lng,
    city: first.address_components.find((c) => c.types.includes("locality"))?.long_name,
  };
}

export const geocodingEnabled = () => Boolean(process.env.GOOGLE_MAPS_API_KEY);
